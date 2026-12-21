// The words in the pictures, one entry per language the docs are written in. English is the
// source and its pictures sit at the root of docs/assets. Every other language gets its own
// folder there, and its wording follows the translated README so picture and page agree.

export interface Copy {
  /** Folder under docs/assets. Empty for English. */
  dir: string;
  /** Locale handed to the renderer: it picks the widget strings and the date format. */
  locale: string;
  /** The two lines under the wordmark of the hero. */
  tagline: [string, string];
  /** The small line under the tagline. */
  promise: string;
  /** The four steps of the flow picture: title and text. */
  steps: Array<[string, string]>;
  /** Comment bodies by comment id. A missing id keeps the English body of sample.ts. */
  bodies: Record<string, string>;
}

const ESSAY = "https://medv.io/blog/your-personal-blog-should-have-comments";

export const copies: Array<Copy> = [
  {
    dir: "",
    locale: "en",
    tagline: ["Comments for your personal blog,", "on your own Cloudflare account."],
    promise: "No login, no tracker, no third party.",
    steps: [
      ["A reader writes", "Name and email are optional. The Worker stores the comment in your D1."],
      [
        "You approve (optional)",
        "With premoderation on, the comment waits for chimein review in your terminal. Turn it off and it is public at once.",
      ],
      ["The build bakes it in", "Public comments become static HTML, so search engines read them."],
      ["The widget catches up", "In the browser it adds whatever was posted after the last build."],
    ],
    bodies: {},
  },
  {
    dir: "zh-CN",
    locale: "zh-CN",
    tagline: ["给个人博客用的评论系统，", "跑在你自己的 Cloudflare 账号上。"],
    promise: "不用登录，没有追踪，没有第三方。",
    steps: [
      ["读者留言", "名字和邮箱可以不填。Worker 把评论存进你的 D1。"],
      ["你来审核 (可选)", "开启审核时，评论等你用 chimein review 在终端里批准。关闭后提交即公开。"],
      ["构建时写入", "公开的评论变成静态 HTML，搜索引擎可以读到。"],
      ["浏览器补齐", "页面加载后，补上最近一次构建之后的新评论。"],
    ],
    bodies: {
      a1: "同意。我把评论关了三年，上个月才重新打开，收到的第一条评论就指出了文章里的一处事实错误。\n\n这种事没人会发邮件告诉你。",
      a2: "说到点子上了。公开的纠正不只帮到作者，也帮到下一位读者。",
      a3: "而且改正之后，这条评论就成了文章的一部分。",
      a4: "我也是。现在我会在文末加一句话，感谢指出问题的人。",
      a5: "那垃圾评论怎么办？我当初就是因为垃圾评论才关掉的。",
      a6: `先审后发就够了。每天看一眼队列，比写一篇文章省事得多。原文在这里: ${ESSAY}`,
      b1: "去年从托管的评论服务换了过来。页面加载更快了，数据也终于归我自己。",
      p1: "第一次在这里留言，顺便试试审核流程。",
      r1: "测试 测试",
    },
  },
  {
    dir: "zh-TW",
    locale: "zh-TW",
    tagline: ["給個人部落格用的留言系統，", "跑在你自己的 Cloudflare 帳號上。"],
    promise: "不用登入，沒有追蹤，沒有第三方。",
    steps: [
      ["讀者留言", "名字和信箱可以不填。Worker 把留言存進你的 D1。"],
      [
        "你來審核 (可選)",
        "開啟審核時，留言等你用 chimein review 在終端機裡核准。關閉後送出即公開。",
      ],
      ["建置時寫入", "公開的留言變成靜態 HTML，搜尋引擎可以讀到。"],
      ["瀏覽器補齊", "頁面載入後，補上最近一次建置之後的新留言。"],
    ],
    bodies: {
      a1: "同意。我把留言關了三年，上個月才重新打開，收到的第一則留言就指出了文章裡的一處事實錯誤。\n\n這種事沒有人會寄信告訴你。",
      a2: "說到重點了。公開的糾正不只幫到作者，也幫到下一位讀者。",
      a3: "而且改正之後，這則留言就成了文章的一部分。",
      a4: "我也是。現在我會在文末加一句話，感謝指出問題的人。",
      a5: "那垃圾留言怎麼辦？我當初就是因為垃圾留言才關掉的。",
      a6: `先審後發就夠了。每天看一眼佇列，比寫一篇文章省事得多。原文在這裡: ${ESSAY}`,
      b1: "去年從託管的留言服務換了過來。頁面載入更快了，資料也終於歸我自己。",
      p1: "第一次在這裡留言，順便試試審核流程。",
      r1: "測試 測試",
    },
  },
  {
    dir: "ja",
    locale: "ja",
    tagline: ["個人ブログのためのコメントシステム。", "自分の Cloudflare アカウントで動きます。"],
    promise: "ログイン不要、トラッカーなし、サードパーティなし。",
    steps: [
      [
        "読者が書く",
        "名前とメールアドレスは任意です。Worker がコメントをあなたの D1 に保存します。",
      ],
      [
        "承認する (任意)",
        "事前モデレーションが有効なら、コメントはターミナルでの chimein review を待ちます。無効ならすぐに公開されます。",
      ],
      ["ビルドが書き込む", "公開されたコメントは静的 HTML になり、検索エンジンが読めます。"],
      ["ウィジェットが補う", "ブラウザでは、最後のビルド以降に投稿されたコメントを追加します。"],
    ],
    bodies: {
      a1: "同感です。3 年間コメント欄を閉じていましたが、先月また開けたところ、最初に届いたコメントが記事の事実誤認を指摘してくれました。\n\nメールでは誰も教えてくれません。",
      a2: "まさにそこです。公開の場での訂正は、著者だけでなく次の読者の役にも立ちます。",
      a3: "しかも直したあとは、そのコメントが記事の一部になります。",
      a4: "私も同じです。今は、指摘してくれた人へのお礼を記事に一行添えています。",
      a5: "でもスパムはどうしていますか？私が閉じたのはスパムが理由でした。",
      a6: `事前モデレーションで十分です。1 日 1 回キューを見るほうが、記事を書くよりずっと楽です。元のエッセイ: ${ESSAY}`,
      b1: "去年、ホスティング型のウィジェットから乗り換えました。ページの表示が速くなり、データもようやく自分のものになりました。",
      p1: "ここでは初めてのコメントです。モデレーションの流れを試しています。",
      r1: "テスト テスト",
    },
  },
];
