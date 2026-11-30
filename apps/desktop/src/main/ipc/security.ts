'IPC 来源安全校验'

import type { IpcMainInvokeEvent, WebContents } from 'electron'

/**
 * 记录经过 Main Process 授权的 Renderer。
 *
 * Key: 受信任的 WebContents
 * Value: 允许加载的完整 URL
 */
const trustedRenderers = new WeakMap<WebContents, string>()

/**
 * 注册受信任的 Renderer。
 *
 * 只能由 Main Process 在创建窗口时调用。
 */
export function registerTrustedRenderer(contents: WebContents, expectedUrl: string): void {
  trustedRenderers.set(contents, new URL(expectedUrl).href)
}

/**
 * 判断 IPC 消息是否来自受信任的 Renderer。
 */
export function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  try {
    const contents = event.sender

    if (contents.isDestroyed()) {
      return false
    }

    const expectedUrl = trustedRenderers.get(contents)

    if (!expectedUrl) {
      return false
    }

    const senderFrame = event.senderFrame
    const mainFrame = contents.mainFrame

    if (!senderFrame || !mainFrame) {
      return false
    }

    // 仅允许主 Frame 发起 IPC 请求。
    if (
      senderFrame.processId !== mainFrame.processId ||
      senderFrame.routingId !== mainFrame.routingId
    ) {
      return false
    }

    // 请求必须来自注册时指定的页面。
    return new URL(senderFrame.url).href === expectedUrl
  } catch {
    // 无法确认来源时，默认拒绝。
    return false
  }
}
