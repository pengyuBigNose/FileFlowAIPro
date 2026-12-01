import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'

import { WorkspaceSchema, type Workspace } from '@fileflow/protocol'

import type { DatabaseManager } from '../storage/database.js'

const WORKSPACE_COLUMNS = `
  id,
  name,
  root_path AS rootPath,
  created_at AS createdAt
`

export class WorkspaceRepository {
  constructor(private readonly database: DatabaseManager) {}

  /**
   * 根据 Workspace ID 查询记录。
   */
  findById(id: string): Workspace | null {
    const row = this.database.connection
      .prepare(
        `
        SELECT ${WORKSPACE_COLUMNS}
        FROM workspaces
        WHERE id = ?
      `
      )
      .get(id)

    return row ? WorkspaceSchema.parse(row) : null
  }

  /**
   * 根据规范化后的根目录查询记录。
   */
  findByRootPath(rootPath: string): Workspace | null {
    const row = this.database.connection
      .prepare(
        `
        SELECT ${WORKSPACE_COLUMNS}
        FROM workspaces
        WHERE root_path = ?
      `
      )
      .get(rootPath)

    return row ? WorkspaceSchema.parse(row) : null
  }

  /**
   * 创建工作空间或复用已有记录。
   *
   * 同一规范化路径复用原来的 Workspace ID。
   */
  open(rootPath: string): Workspace {
    return this.database.transaction(() => {
      const now = new Date().toISOString()

      this.database.connection
        .prepare(
          `
          INSERT INTO workspaces (
            id,
            name,
            root_path,
            created_at,
            last_opened_at
          )
          VALUES (?, ?, ?, ?, ?)

          ON CONFLICT(root_path)
          DO UPDATE SET
            name = excluded.name,
            last_opened_at = excluded.last_opened_at
        `
        )
        .run(randomUUID(), basename(rootPath), rootPath, now, now)

      const workspace = this.findByRootPath(rootPath)

      if (!workspace) {
        throw new Error('Failed to retrieve persisted workspace')
      }

      this.database.connection
        .prepare(
          `
          UPDATE workspace_state
          SET active_workspace_id = ?
          WHERE id = 1
        `
        )
        .run(workspace.id)

      return workspace
    })
  }

  /**
   * 查询上次选中的工作空间。
   */
  getActive(): Workspace | null {
    const row = this.database.connection
      .prepare(
        `
        SELECT
          w.id,
          w.name,
          w.root_path AS rootPath,
          w.created_at AS createdAt
        FROM workspace_state AS s

        INNER JOIN workspaces AS w
          ON w.id = s.active_workspace_id

        WHERE s.id = 1
      `
      )
      .get()

    return row ? WorkspaceSchema.parse(row) : null
  }

  /**
   * 查询最近使用的工作空间。
   */
  listRecent(): Workspace[] {
    const rows = this.database.connection
      .prepare(
        `
        SELECT ${WORKSPACE_COLUMNS}
        FROM workspaces

        ORDER BY
          last_opened_at DESC,
          id ASC

        LIMIT 20
      `
      )
      .all()

    return rows.map((row) => {
      return WorkspaceSchema.parse(row)
    })
  }

  /**
   * 清除当前选中状态。
   * 历史工作空间记录继续保留。
   */
  clearActive(): void {
    this.database.connection
      .prepare(
        `
        UPDATE workspace_state
        SET active_workspace_id = NULL
        WHERE id = 1
      `
      )
      .run()
  }
}
