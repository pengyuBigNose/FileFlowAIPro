'应用导航配置'

export const navigation = [
  {
    key: 'dashboard',
    label: '工作台'
  },
  {
    key: 'files',
    label: '我的文件'
  },
  {
    key: 'duplicates',
    label: '重复文件'
  },
  {
    key: 'automation',
    label: '自动化'
  },
  {
    key: 'history',
    label: '操作历史'
  },
  {
    key: 'settings',
    label: '设置'
  }
] as const

export type PageId = (typeof navigation)[number]['key']
