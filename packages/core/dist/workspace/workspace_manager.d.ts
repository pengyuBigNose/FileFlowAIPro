import { type Workspace, type WorkspaceSnapshot } from '@fileflow/protocol';
import { type DirectoryGrant } from '../security/permission_registry.js';
import type { WorkspaceRepository } from './workspace_repository.js';
export declare class WorkspaceManager {
    private readonly repository;
    private current;
    private readonly permissions;
    private busy;
    private restoredUnavailable;
    constructor(repository: WorkspaceRepository);
    /**
     * 恢复上一次的工作空间记录。
     *
     * 此操作不授予文件访问权限。
     */
    restore(): Promise<WorkspaceSnapshot>;
    /**
     * 创建或重新打开工作空间。
     *
     * canCommit 由受信任的宿主提供，
     * 用于异步验证结束后的请求有效性检查。
     */
    openDirectory(path: string, canCommit?: () => boolean): Promise<Workspace>;
    /**
     * 查询本次会话已经授权的工作空间。
     */
    getCurrent(): Workspace | null;
    /**
     * 查询历史工作空间记录。
     * 不会为该记录建立访问授权。
     */
    getSavedWorkspace(id: string): Workspace | null;
    /**
     * 查询用于 UI 展示的完整状态。
     */
    getSnapshot(): WorkspaceSnapshot;
    /**
     * 仅返回真实会话授权范围。
     */
    getAuthorizedRoot(workspaceId: string): string;
    /**
     * 关闭工作空间并撤销会话授权。
     *
     * 历史记录不会被删除。
     */
    close(): null;
    private assertIdle;
    /**
     * 获取当前会话的有效授权对象。
     *
     * 仅供 Core 安全模块及受信任宿主调用。
     */
    getAuthorization(workspaceId: string): DirectoryGrant;
}
//# sourceMappingURL=workspace_manager.d.ts.map