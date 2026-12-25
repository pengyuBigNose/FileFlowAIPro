import { useEffect, useMemo, useRef, type ReactElement } from 'react'
import { Card, Empty } from 'antd'
import { useTranslation } from 'react-i18next'
import * as echarts from 'echarts/core'
import {
  PieChart,
  TreemapChart,
  type PieSeriesOption,
  type TreemapSeriesOption
} from 'echarts/charts'
import { TooltipComponent, type TooltipComponentOption } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { CatalogSummary, RegularFileCategory } from '@fileflow/protocol'
import { categoryMetrics } from '../../../shared/design/analysis_model'
import { getDesignPalette } from '../../../shared/design/theme'
import { useThemeMode } from '../../../shared/hooks/useThemeMode'
import { formatBytes } from '../../files/format'

echarts.use([PieChart, TreemapChart, TooltipComponent, CanvasRenderer])
type ChartOption = echarts.ComposeOption<
  PieSeriesOption | TreemapSeriesOption | TooltipComponentOption
>

function ChartCanvas({
  option,
  onSelect
}: {
  option: ChartOption
  onSelect: (name: string) => void
}): ReactElement {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<echarts.EChartsType | null>(null)

  // The chart and resize observer belong to the DOM host, not to its props.
  useEffect(() => {
    const element = host.current
    if (!element) return
    const chart = echarts.init(element, undefined, { renderer: 'canvas' })
    instance.current = chart
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!chart.isDisposed() && element.clientWidth > 0 && element.clientHeight > 0) {
          chart.resize()
        }
      })
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      instance.current = null
      chart.dispose()
    }
  }, [])

  // Update the existing instance instead of destroying it when options change.
  useEffect(() => {
    instance.current?.setOption(option, { notMerge: true })
  }, [option])

  // Refresh only the click listener. Cleanup removes the exact previous handler.
  useEffect(() => {
    const chart = instance.current
    if (!chart) return
    chart.on('click', handleClick)
    function handleClick(event: { componentType?: string; data?: unknown }): void {
      const data = event.data
      if (
        event.componentType === 'series' &&
        data &&
        typeof data === 'object' &&
        'id' in data &&
        typeof data.id === 'string'
      ) {
        onSelect(data.id)
      }
    }
    return () => {
      if (!chart.isDisposed()) chart.off('click', handleClick)
    }
  }, [onSelect])

  return <div ref={host} className="ff-analysis-chart" aria-hidden="true" />
}

export function CategoryCharts({
  summary,
  onCategory
}: {
  summary: CatalogSummary
  onCategory: (category: RegularFileCategory) => void
}): ReactElement {
  const { t, i18n } = useTranslation(['files', 'dashboard'])
  const locale = i18n.resolvedLanguage ?? 'en-US'
  const themeMode = useThemeMode()
  const palette = getDesignPalette(themeMode)
  const metrics = useMemo(
    () =>
      categoryMetrics(summary.statistics).map((item) => ({
        ...item,
        name: t(`category_${item.category}`)
      })),
    [summary.statistics, t]
  )
  const count = useMemo(
    (): ChartOption => ({
      animation: false,
      tooltip: {
        trigger: 'item',
        renderMode: 'richText',
        backgroundColor: palette.elevated,
        borderColor: palette.border,
        textStyle: { color: palette.text },
        formatter: '{b}: {c} ({d}%)'
      },
      series: [
        {
          type: 'pie',
          radius: ['58%', '82%'],
          center: ['50%', '50%'],
          label: { show: false },
          labelLine: { show: false },
          itemStyle: { borderColor: palette.surface, borderWidth: 2 },
          data: metrics.map((item) => ({
            id: item.category,
            name: item.name,
            value: item.count,
            itemStyle: { color: item.color }
          }))
        }
      ]
    }),
    [metrics, palette]
  )
  const positiveBytes = useMemo(
    () => metrics.filter((item) => BigInt(item.totalBytes) > 0n),
    [metrics]
  )
  const size = useMemo(
    (): ChartOption => ({
      animation: false,
      tooltip: { show: false },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          top: 4,
          bottom: 4,
          left: 4,
          right: 4,
          label: { show: true, color: '#ffffff', overflow: 'truncate', formatter: '{b}' },
          itemStyle: { borderColor: palette.surface, borderWidth: 2, gapWidth: 2 },
          data: positiveBytes.map((item) => ({
            id: item.category,
            name: item.name,
            value: Number(item.totalBytes),
            itemStyle: { color: item.color }
          }))
        }
      ]
    }),
    [positiveBytes, palette]
  )
  function selectById(id: string): void {
    const item = metrics.find((entry) => entry.category === id)
    if (item) onCategory(item.category)
  }
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  })
  const countText = (value: number): string =>
    value > 0 && value < 0.01 ? '<0.01%' : `${percent.format(value)}%`
  return (
    <div className="ff-dashboard-grid ff-analysis-grid">
      <Card title={t('dashboard:countTitle')} className="ff-analysis-card">
        {metrics.length ? (
          <>
            <div className="ff-donut-wrap">
              <ChartCanvas option={count} onSelect={selectById} />
              <div className="ff-donut-center">
                <strong>{number.format(summary.statistics.totalFiles)}</strong>
                <span>{t('dashboard:files')}</span>
              </div>
            </div>
            <div className="ff-analysis-legend">
              {metrics.map((item) => (
                <button
                  key={item.category}
                  type="button"
                  className="ff-legend-button"
                  onClick={() => onCategory(item.category)}
                >
                  <span className="ff-color-dot" style={{ background: item.color }} />
                  <span className="ff-legend-name">{item.name}</span>
                  <span>{number.format(item.count)}</span>
                  <strong>{countText(item.countPercent)}</strong>
                </button>
              ))}
            </div>
            <p className="ff-analysis-note">{t('dashboard:clickHint')}</p>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('noStatistics')} />
        )}
      </Card>
      <Card title={t('dashboard:sizeTitle')} className="ff-analysis-card">
        {positiveBytes.length ? (
          <>
            <div className="ff-analysis-total">
              {formatBytes(summary.statistics.totalBytes, locale)}
            </div>
            <ChartCanvas option={size} onSelect={selectById} />
            <div className="ff-analysis-legend">
              {[...positiveBytes]
                .sort((a, b) =>
                  BigInt(a.totalBytes) === BigInt(b.totalBytes)
                    ? a.category.localeCompare(b.category)
                    : BigInt(a.totalBytes) > BigInt(b.totalBytes)
                      ? -1
                      : 1
                )
                .map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    className="ff-legend-button"
                    onClick={() => onCategory(item.category)}
                  >
                    <span className="ff-color-dot" style={{ background: item.color }} />
                    <span className="ff-legend-name">{item.name}</span>
                    <strong>{formatBytes(item.totalBytes, locale)}</strong>
                  </button>
                ))}
            </div>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('dashboard:noBytes')} />
        )}
        <p className="ff-analysis-note">{t('dashboard:logicalNotice')}</p>
      </Card>
    </div>
  )
}
