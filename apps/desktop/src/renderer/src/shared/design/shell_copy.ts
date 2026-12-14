/** Renderer-local copy for new shell labels. Existing domain labels remain in @fileflow/i18n. */
const en = {
  expand: 'Expand navigation',
  collapse: 'Collapse navigation',
  navigation: 'Main navigation',
  workspaceGroup: 'Workspace',
  toolsGroup: 'Tools',
  settingsGroup: 'Preferences',
  local: 'Local-first workspace',
  workspaceSwitching: 'Switching workspace…',
  openFiles: 'Open files',
  appearance: 'Appearance',
  settingsFailed: 'Settings could not be saved. Open settings.',
  overview: 'WORKSPACE OVERVIEW',
  notIndexed: 'No current index',
  openWorkspace: 'Choose a workspace',
  openWorkspaceDescription:
    'Choose a local directory to start discovering files. You control which workspace is authorized.',
  authorizedDescription: 'Browse files and manage the current scan in your authorized workspace.',
  needsAuthorization: 'Authorization required',
  needsAuthorizationDescription: 'Reauthorize the workspace before accessing its files.',
  scannedSize: 'Indexed logical size',
  indexedFiles: 'Indexed files',
  indexedDirectories: 'Indexed folders',
  indexCoverage: 'Index coverage',
  indexPending: 'Index not available',
  distribution: 'File categories',
  noCategories: 'No indexed files to display',
  scanDetails: 'Scan details',
  scanTime: 'Scan finished',
  upcoming: 'Upcoming capabilities',
  planned: 'Not implemented yet',
  noTasks: 'Task history will be available when execution is implemented.'
} as const

type ShellCopy = { readonly [K in keyof typeof en]: string }
const zh: ShellCopy = {
  expand: '展开导航',
  collapse: '收起导航',
  navigation: '主导航',
  workspaceGroup: '工作空间',
  toolsGroup: '工具',
  settingsGroup: '偏好设置',
  local: '本地优先 · 工作空间',
  workspaceSwitching: '正在切换工作空间…',
  openFiles: '打开文件管理',
  appearance: '外观',
  settingsFailed: '设置保存失败，打开设置查看。',
  overview: '工作空间概览',
  notIndexed: '暂无当前索引',
  openWorkspace: '选择工作空间',
  openWorkspaceDescription: '选择本地目录开始发现文件。你可以控制当前会话的工作空间授权。',
  authorizedDescription: '浏览已授权工作空间中的文件，并管理当前扫描任务。',
  needsAuthorization: '需要授权',
  needsAuthorizationDescription: '重新授权工作空间后才能访问文件。',
  scannedSize: '索引逻辑大小',
  indexedFiles: '已索引文件',
  indexedDirectories: '已索引目录',
  indexCoverage: '索引覆盖范围',
  indexPending: '索引不可用',
  distribution: '文件类别分布',
  noCategories: '暂无已索引文件可展示',
  scanDetails: '扫描详情',
  scanTime: '扫描完成时间',
  upcoming: '后续能力',
  planned: '尚未实现',
  noTasks: '文件执行引擎完成后将提供任务历史。'
}

export function getShellCopy(language: string | undefined): ShellCopy {
  return language?.toLowerCase().startsWith('zh') ? zh : en
}
