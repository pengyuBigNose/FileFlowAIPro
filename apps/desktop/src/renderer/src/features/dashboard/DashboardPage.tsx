import {
  Button,
  Card,
  Col,
  Empty,
  Row,
  Space,
  Statistic,
  Typography
} from 'antd'

import {
  FileOutlined,
  CopyOutlined,
  ApartmentOutlined,
  CheckCircleOutlined,
  FolderOpenOutlined
} from '@ant-design/icons'

import { useAppStore } from '../../app/store'

const statistics = [
  {
    title: '文件总数',
    icon: <FileOutlined />,
    value: 0
  },
  {
    title: '重复文件',
    icon: <CopyOutlined />,
    value: 0
  },
  {
    title: '自动化规则',
    icon: <ApartmentOutlined />,
    value: 0
  },
  {
    title: '已执行任务',
    icon: <CheckCircleOutlined />,
    value: 0
  }
]

export function DashboardPage() {
  const navigate = useAppStore((s) => s.navigate)

  return (
    <div className="page">
      <div className="page-heading">
        <Typography.Title level={2}>
          工作台
        </Typography.Title>

        <Typography.Text type="secondary">
          本地文件管理与自动化中心
        </Typography.Text>
      </div>

      <Row gutter={[16, 16]}>
        {statistics.map((item) => (
          <Col key={item.title} xs={12} xl={6}>
            <Card>
              <Statistic
                title={item.title}
                value={item.value}
                prefix={item.icon}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Card title="快速开始">
        <Space wrap>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            onClick={() => navigate('files')}
          >
            选择工作目录
          </Button>

          <Button
            icon={<CopyOutlined />}
            onClick={() => navigate('duplicates')}
          >
            检测重复文件
          </Button>

          <Button
            icon={<ApartmentOutlined />}
            onClick={() => navigate('automation')}
          >
            创建自动化规则
          </Button>
        </Space>
      </Card>

      <Card title="最近任务">
        <Empty description="暂无任务记录" />
      </Card>
    </div>
  )
}