import { Alert, Button, Card, Col, Empty, Row, Space, Statistic, Typography } from 'antd'
import type { ReactElement } from 'react'
import {
  FileOutlined,
  CopyOutlined,
  ApartmentOutlined,
  CheckCircleOutlined,
  FolderOpenOutlined
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'

import { useAppStore } from '../../app/store'
import { RuntimeStatusCard } from './RuntimeStatusCard'
import { useWorkspaceStore } from '../workspace/store'
import { WorkspaceCard } from '../workspace/components/WorkspaceCard'
import { DashboardFileStatistics } from '../files/components/ScanPanel'
import { useDiscoveryStore } from '../files/store'

export function DashboardPage(): ReactElement {
  const navigate = useAppStore((s) => s.navigate)
  const selectDirectory = useWorkspaceStore((state) => state.selectDirectory)
  const workspaceBusy = useWorkspaceStore((state) => state.busy)
  const workspaceError = useWorkspaceStore((state) => state.error)
  const { t } = useTranslation(['dashboard', 'workspace', 'errors'])
  const discoveredFileCount = useDiscoveryStore((state) => state.summary?.statistics.totalFiles)

  const statistics = [
    {
      title: t('totalFiles'),
      icon: <FileOutlined />,
      value: discoveredFileCount ?? '—'
    },
    {
      title: t('duplicateFiles'),
      icon: <CopyOutlined />,
      value: 0
    },
    {
      title: t('workflows'),
      icon: <ApartmentOutlined />,
      value: 0
    },
    {
      title: t('completedTasks'),
      icon: <CheckCircleOutlined />,
      value: 0
    }
  ]

  async function handleSelectDirectory(): Promise<void> {
    const selected = await selectDirectory()
    if (!selected) {
      navigate('files')
    }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>{t('title')}</Typography.Title>

        <Typography.Text type="secondary">{t('description')}</Typography.Text>
      </div>

      <Row gutter={[16, 16]}>
        {statistics.map((item) => (
          <Col key={item.title} xs={12} xl={6}>
            <Card>
              <Statistic title={item.title} value={item.value} prefix={item.icon} />
            </Card>
          </Col>
        ))}
      </Row>

      <Card title={t('quickStart')}>
        <Space wrap>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            loading={workspaceBusy === 'select'}
            disabled={workspaceError !== null && workspaceBusy !== 'select'}
            onClick={(): void => {
              void handleSelectDirectory()
            }}
          >
            {t('workspace:select')}
          </Button>

          <Button icon={<CopyOutlined />} onClick={() => navigate('duplicates')}>
            {t('findDuplicates')}
          </Button>

          <Button icon={<ApartmentOutlined />} onClick={() => navigate('automation')}>
            {t('createWorkflow')}
          </Button>
        </Space>
      </Card>
      {workspaceError && (
        <Alert
          type="error"
          showIcon
          message="无法选择工作目录"
          description={`${workspaceError.code}: ${workspaceError.message}`}
        />
      )}
      <WorkspaceCard />

      <DashboardFileStatistics />

      <RuntimeStatusCard />

      <Card title={t('recentTasks')}>
        <Empty description={t('noTasks')} />
      </Card>
    </div>
  )
}
