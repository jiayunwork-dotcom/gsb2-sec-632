# 巡展字牌

Node 22，`npm ci` 后用 `npm run dev` 试排。`npm run build` 排常展，`npm run build -- --mode winter` 排冬展，发布整个 `dist/`。页面标题、横幅、入场券和点开才显示的交通提示由展务编辑维护。`npm test` 检查票面。

`.env.production`、`.env.winter` 是两期定稿，`.env.development` 是样张。每行一项 `VITE_` 开头的文案名，等号右边写普通文字和 `${VITE_名称}` 引用；文案名只用大写英文字母、数字和下划线。可以在本机 `.env`、`.env.local`、`.env.[mode].local` 或命令环境里设同名文案试排，例如 `VITE_BANNER=排版样张 npm run build`。这里只用虚构的展览文案。

临时展没有定稿，用 `.env` 写齐四处文字后执行 `npm run build -- --mode sample` 试排。校样员用 `npm run build -- --sourcemap` 出工作样（临时展/工作样不是发布，映射只出现在这些非发布模式）。`npm run proof` 从最近一次发布的清单列出交给各印制组的直接用字，每条 JSON 记录包含产物相对路径 file、来源 source 和文案名 key；三项都相同才合成一行。`npm run notify -- VITE_PASS` 查这条文案的试改会影响哪些组，输出相同格式的数组，没变化时为空数组；试改触及缺稿或循环引用时非零退出。HTML 交给标题组，脚本按来源分给各组。

发布（`production`、`winter` 两期）只认 `.env.production`、`.env.winter` 定稿并展开其中的 `${VITE_名称}` 引用；命令环境、`.env`、`.env.local`、`.env.[mode].local` 里的同名试排字不会进 `dist`。发布产物不含 sourcemap、映射链接和源码原文，发布清单写在不公开的 `.proof/manifest.json`。
