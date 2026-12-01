'IPC测试'

import { describe, expect, it, vi } from 'vitest'
import { registerTrustedRenderer, isTrustedSender } from '../apps/desktop/src/main/ipc/security'
import { createIpcHandler } from '../apps/desktop/src/main/ipc/handler'
import { getRuntimeInfo } from '../packages/core/dist/index.js'

import {
  ErrorCode,
  RuntimeInfoRequestSchema,
  RuntimeInfoResultSchema,
  WorkspaceRequestSchema,
  WorkspaceResultSchema,
  WorkspaceRecentRequestSchema,
  WorkspaceSelectionResultSchema,
  type WorkspaceSelection,
  type Workspace,
  type RuntimeInfo
} from '../packages/protocol/dist/index.js'

const TRUSTED_URL = 'http://localhost:5173/'

type Sender = Parameters<typeof registerTrustedRenderer>[0]

type InvokeEvent = Parameters<typeof isTrustedSender>[0]

interface EventOptions {
  registered?: boolean
  url?: string
  iframe?: boolean
  missingFrame?: boolean
}

/**
 * 构造模拟 Electron IPC Event。
 *
 * 不启动真实 Electron 进程。
 */
function createEvent(options: EventOptions = {}): InvokeEvent {
  const { registered = true, url = TRUSTED_URL, iframe = false, missingFrame = false } = options

  const mainFrame = {
    processId: 1,
    routingId: 1,
    url
  }

  const sender = {
    isDestroyed: () => false,
    mainFrame
  } as unknown as Sender

  const senderFrame = missingFrame
    ? null
    : {
        ...mainFrame,
        routingId: iframe ? 2 : 1
      }

  if (registered) {
    registerTrustedRenderer(sender, TRUSTED_URL)
  }

  return {
    sender,
    senderFrame
  } as unknown as InvokeEvent
}

describe('IPC Sender Security', () => {
  it('accepts a trusted renderer', () => {
    const event = createEvent()

    expect(isTrustedSender(event)).toBe(true)
  })

  it('rejects an unregistered renderer', () => {
    const event = createEvent({
      registered: false
    })

    expect(isTrustedSender(event)).toBe(false)
  })

  it('rejects an iframe request', () => {
    const event = createEvent({
      iframe: true
    })

    expect(isTrustedSender(event)).toBe(false)
  })

  it('rejects an unexpected renderer URL', () => {
    const event = createEvent({
      url: 'https://example.com/'
    })

    expect(isTrustedSender(event)).toBe(false)
  })

  it('rejects a missing sender frame', () => {
    const event = createEvent({
      missingFrame: true
    })

    expect(isTrustedSender(event)).toBe(false)
  })
})

describe('IPC Handler', () => {
  it('returns a valid runtime response', async () => {
    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,
      getRuntimeInfo
    )

    const result = await handler(createEvent())

    expect(result).toEqual({
      success: true,
      data: getRuntimeInfo()
    })
  })

  it('rejects unauthorized requests', async () => {
    const execute = vi.fn(getRuntimeInfo)

    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,
      execute
    )

    const result = await handler(
      createEvent({
        registered: false
      })
    )

    expect(result).toMatchObject({
      success: false,
      error: {
        code: ErrorCode.PERMISSION_DENIED
      }
    })

    expect(execute).not.toHaveBeenCalled()
  })

  it('rejects unexpected request arguments', async () => {
    const execute = vi.fn(getRuntimeInfo)

    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,
      execute
    )

    const result = await handler(createEvent(), 'unexpected argument')

    expect(result).toMatchObject({
      success: false,
      error: {
        code: ErrorCode.INVALID_ARGUMENT
      }
    })

    expect(execute).not.toHaveBeenCalled()
  })

  it('sanitizes unexpected business errors', async () => {
    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,

      (): RuntimeInfo => {
        throw new Error('Sensitive internal filesystem details')
      }
    )

    const result = await handler(createEvent())

    expect(result).toEqual({
      success: false,
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'An unexpected internal error occurred'
      }
    })
  })

  it('rejects an invalid business response', async () => {
    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,

      (): RuntimeInfo =>
        ({
          ...getRuntimeInfo(),
          protocolVersion: 999
        }) as unknown as RuntimeInfo
    )

    const result = await handler(createEvent())

    expect(result).toMatchObject({
      success: false,
      error: {
        code: ErrorCode.INTERNAL_ERROR
      }
    })
  })
})

/**
 * IPC Handler 测试：工作空间相关
 */
describe('Workspace IPC Infrastructure', () => {
  it('passes the trusted event to the business handler', async () => {
    const event = createEvent()

    const execute = vi.fn((_event: InvokeEvent): RuntimeInfo => getRuntimeInfo())

    const handler = createIpcHandler<[], RuntimeInfo>(
      RuntimeInfoRequestSchema,
      RuntimeInfoResultSchema,
      execute
    )

    await handler(event)

    expect(execute).toHaveBeenCalledWith(event)
  })

  it('rejects directory paths supplied by the renderer', async () => {
    const execute = vi.fn((): Workspace | null => null)

    const handler = createIpcHandler<[], Workspace | null>(
      WorkspaceRequestSchema,
      WorkspaceResultSchema,
      execute
    )

    const result = await handler(createEvent(), 'C:/Windows')

    expect(result).toMatchObject({
      success: false,
      error: {
        code: ErrorCode.INVALID_ARGUMENT
      }
    })

    expect(execute).not.toHaveBeenCalled()
  })
})

describe('Persistent Workspace IPC', () => {
  const workspaceId = '8db1c6a2-81e6-4f47-9fa4-f1d527bb7ef9'

  it('rejects paths as recent workspace identifiers', async () => {
    const execute = vi.fn((): WorkspaceSelection => ({
      selected: false,

      snapshot: {
        status: 'empty',
        workspace: null,
        recent: []
      }
    }))

    const handler = createIpcHandler<[string], WorkspaceSelection>(
      WorkspaceRecentRequestSchema,
      WorkspaceSelectionResultSchema,
      execute
    )

    const result = await handler(createEvent(), 'C:/Windows')

    expect(result).toMatchObject({
      success: false,

      error: {
        code: ErrorCode.INVALID_ARGUMENT
      }
    })

    expect(execute).not.toHaveBeenCalled()
  })

  it('passes a validated workspace ID to the handler', async () => {
    const execute = vi.fn((): WorkspaceSelection => ({
      selected: false,

      snapshot: {
        status: 'empty',
        workspace: null,
        recent: []
      }
    }))

    const handler = createIpcHandler<[string], WorkspaceSelection>(
      WorkspaceRecentRequestSchema,
      WorkspaceSelectionResultSchema,
      execute
    )

    const event = createEvent()

    const result = await handler(event, workspaceId)

    expect(result.success).toBe(true)

    expect(execute).toHaveBeenCalledWith(event, workspaceId)
  })
})
