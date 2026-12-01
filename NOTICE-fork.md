# NOTICE：二开 fork

本仓库是 **yzz 的二开 fork**，基于：

- 上游项目：dsh-personal-workbench（https://github.com/Dely0/dsh-personal-workbench）
- 上游作者与版权：Copyright (c) 2026 Du Penglai
- 上游许可证：MIT（见 [LICENSE](./LICENSE)，本 fork 原样保留，未做任何修改）
- fork 基线版本：1.17.2

## 本 fork 的修改（自 2026-12-01 起）

新增「项目」层：`projects` 表 + `tasks.project_id`（迁移 20）、项目 CRUD 的 API 与仓储、
任务页项目页签与项目管理、新建/编辑任务时的项目选择、AI 工具的 `project` 参数与
`workbench_list_projects`。逐条清单见 [README.md](./README.md#本-fork-改了什么)。

## 许可

本 fork 依据 MIT 许可证同样以 MIT 授权发布。第三方组件的版权与许可见
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) 与仓库内的 `LICENSE-*` 文件。
