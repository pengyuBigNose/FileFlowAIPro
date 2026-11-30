import { Card, Empty, Typography } from 'antd'
import type { ReactElement } from 'react'

interface PlaceholderPageProps {
  title: string
  description: string
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps): ReactElement {
  return (
    <div className="page">
      <Typography.Title level={2}>{title}</Typography.Title>

      <Card>
        <Empty description={description} />
      </Card>
    </div>
  )
}
