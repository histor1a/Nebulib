# Nutstore attachment checks

For a personal library configure Zotero desktop with your own Nutstore WebDAV account and dedicated app password. Keep secrets outside chat and the vault. Let Zotero perform synchronization. Use the setup command below and request permission before --web or --dav. The latter downloads the selected attachment archive for local comparison. Report local, metadata and remote status separately. Do not upload a second copy.

# 坚果云版 · 个人文库附件同步

先确认使用个人文库。如需联网核对题录，请按 [Zotero 配置](../../../skills/nebulib-ingest/references/zotero.md) 配置自己的 Zotero Web API Key。群组库不支持这种 WebDAV 附件同步。示例练习及本地模式都无需联网。

## 首次设置

1. 在[坚果云账号安全设置](https://help.jianguoyun.com/?p=2064)中为 Zotero 生成专用应用密码。不能使用账号登录密码，也不要把它发到聊天里。
2. 在 Zotero 桌面端登录本人的 Zotero 账号，进入同步设置，将“我的文库”附件同步切换至 WebDAV。选择 HTTPS，服务器填写 `dav.jianguoyun.com/dav/`，若输入框自带协议请勿重复填写。使用自己的坚果云用户名及专用应用密码，点“验证服务器”。已有其他同步服务时先说明迁移影响，取得授权后再切换。不要把 Zotero 数据库目录放入同步盘。
3. 用 Zotero 完成实际同步。只让 Zotero 管理上传、冲突和重试。验证服务器通过仅说明连接可用。若账号已有其他服务端地址，沿用原设置，不用下面这条直连检查。

## 逐篇核验

优先在另一台设备上确认同一附件可下载、打开。也可以在用户明确授权后运行下列可选的只读核验。直接核验只支持坚果云官方地址及默认 zotero 目录。在本地私有环境配置 `NUTSTORE_USERNAME` 和为核验器另行生成的 `NUTSTORE_APP_PASSWORD`。不读取 Zotero 保存的密码。只用桌面同步时无需把坚果云凭据提供给 Agent 进程。

```text
python -B -X utf8 scripts/nutstore_check.py --setup
python -B -X utf8 scripts/nutstore_check.py --zotero-dir "Z" --parent P --attachment A --web --dav
```

Z、P、A 见 [Zotero 配置](../../../skills/nebulib-ingest/references/zotero.md)。可省略 --web 或 --dav 分项核验。--dav 会消耗下载流量，从坚果云读取指定附件压缩包，在内存中比较文件哈希。仅支持单文件压缩包，上限 256 MiB，过大或格式不符改为人工核对。出现 HTTP 401、403、404、429、未核实或内容不同，分别检查凭据、权限、同步进度、限流和附件版本。禁止为消除报错重传或覆盖文件。

回执分别报告本地 PDF 可读、Zotero 题录关系、坚果云远端文件一致、其他设备验证情况。只有 remote_pdf_matches 表示远端字节与本地匹配，不能据此断言所有设备同步完成。离线或未授权时如实写“未核验”。

[Zotero 同步说明](https://www.zotero.org/support/sync) · [坚果云帮助中心](https://help.jianguoyun.com/)
