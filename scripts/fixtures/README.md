# Explore 媒体验证夹具

本目录只服务 `scripts/explore-*.cjs` 的隔离浏览器验证，不是正式业务数据或运行时资源。

## 有效视频

- `explore-test-video-valid.webm`：MDN 交互示例的 CC0 花朵视频，源地址 <https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.webm>。
- 下载后大小：554,058 字节；SHA-256：`c6f8a348953395598a9a73b9bab1676436410797bce9f398f4be1531d6e76dda`。
- 在独立临时 Edge profile 中用 `<video preload="auto" muted playsinline>` 验证：`loadedmetadata → loadeddata → canplay → playing`，`videoWidth=960`、`videoHeight=540`、`duration≈5.059s`、`error=null`、`currentTime>0`，绘制到 canvas 后 518,400 像素全部非黑。浏览器测试主脚本另行从本文件计算大小/哈希并记录结构化结果。
- 仅作解码/视频路径测试，不写入任何正式用户库；测试只导入临时 profile 的 IndexedDB。

## 故意损坏的视频

- `explore-test-video-corrupt.webm`：9 字节无效 EBML 数据，不应当被当作正常视频成功样本。
- 当前 Edge 对它的媒体错误为 `MEDIA_ERR_SRC_NOT_SUPPORTED`（code 4），`FFmpegDemuxer: open context failed`，`readyState=0`、`videoWidth=0`。它用于验证失败占位和视频类型标签，不能用于替代有效视频验收。

## 加载失败的独立探针

- `scripts/explore-media-fixture-check.cjs` 还在本机临时端口启动仅用于诊断的 HTTP 服务：对 `/interrupted-download.webm` 返回 `video/webm` 响应头和完整声明长度，但不在发送媒体正文前主动断开连接。这是受控的加载/传输失败源，不是损坏视频容器。
- 当前 headless Edge 对“尚未收到正文即断开”的分类结果是 `outcome=error`、`readyState=0`、`videoWidth=0`、`MediaError.code=4`、消息 `MEDIA_ELEMENT_ERROR: Format error`；它没有提供 `MEDIA_ERR_NETWORK(2)`。诊断按受控原因记为 `loading_failure_transport`，不会伪称浏览器返回了 code 2。
- 有效视频（`success_first_frame`）、损坏容器（`decode_failure`，FFmpegDemuxer 错误）与中断传输（`loading_failure_transport`）分别记录完整事件、错误、像素结果和退出码。

临时目录中的 `lw-k381-*` 线索或诊断中间产物未被当作仓库夹具；正式测试只读本目录内的两份稳定文件。
