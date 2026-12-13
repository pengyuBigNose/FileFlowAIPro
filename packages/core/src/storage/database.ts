import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { runMigrations } from './migrations.js'

/**
 * FileFlow SQLite 数据库管理器。
 */
export class DatabaseManager {
  private readonly db: DatabaseSync
  private poisoned = false
  get connection(): DatabaseSync {
    if (this.closed || this.poisoned) {
      throw new Error('Database is closed or unusable')
    }
    return this.db
  }
  private closed = false
  readonly filePath: string

  constructor(filePath: string) {
    this.filePath = filePath === ':memory:' ? filePath : resolve(filePath)
    if (filePath !== ':memory:') {
      mkdirSync(dirname(filePath), {
        recursive: true
      })
    }
    this.db = new DatabaseSync(filePath)
    try {
      this.configure()
      runMigrations(this.connection)
    } catch (error) {
      this.close()
      throw error
    }
  }

  /**
   * 配置 SQLite 连接。
   */
  private configure(): void {
    this.connection.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
    `)
  }

  /**
   * 执行同步数据库事务。
   *
   * callback 中禁止使用异步任务和文件修改操作。
   */
  transaction<T>(callback: () => T): T {
    if (this.closed) {
      throw new Error('Database is closed')
    }
    this.connection.exec('BEGIN IMMEDIATE')
    try {
      const result = callback()
      if (result instanceof Promise) {
        throw new Error('Database transaction must be synchronous')
      }
      this.connection.exec('COMMIT')
      return result
    } catch (error) {
      try {
        this.db.exec('ROLLBACK')
      } catch (rollback) {
        this.poisoned = true
        throw new AggregateError([error, rollback], 'Database transaction and rollback failed')
      }
      throw error
    }
  }

  /**
   * 关闭数据库连接。
   */
  close(): void {
    if (this.closed) {
      return
    }
    this.db.close()
    this.closed = true
  }
}
