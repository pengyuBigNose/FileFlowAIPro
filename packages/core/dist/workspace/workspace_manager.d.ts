import { type Workspace } from '@fileflow/protocol';
/**
 * FileFlow 工作空间管理器。
 *
 * 当前版本仅管理一个活动工作空间。
 */
export declare class WorkspaceManager {
    private current;
    private readonly permissions;
    private busy;
    /**
     * 创建或切换工作空间。
     *
     * 此方法只应由受信任的宿主程序调用。
     */
    openDirectory(path: string): Promise<Workspace>;
    /**
     * 获取当前工作空间。
     */
    getCurrent(): Workspace | null;
    /**
     * 获取当前会话内已授权的根目录。
     */
    getAuthorizedRoot(workspaceId: string): string;
    /**
     * 关闭当前工作空间并撤销授权。
     */
    close(): null;
}
//# sourceMappingURL=workspace_manager.d.ts.map