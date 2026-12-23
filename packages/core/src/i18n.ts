export interface Strings {
  title: string;
  empty: string;
  placeholder: string;
  replyPlaceholder: string;
  /** Appended to the placeholder when showMinWordsHint is on. {n} is the minimum. */
  minWordsHint: string;
  name: string;
  email: string;
  optional: string;
  emailNote: string;
  submit: string;
  submitting: string;
  reply: string;
  cancel: string;
  /** {name} is the author being replied to. */
  replyingTo: string;
  like: string;
  anonymous: string;
  pending: string;
  pendingNote: string;
  rejected: string;
  rejectedNote: string;
  dismiss: string;
  delete: string;
  /** The delete button after the first click. A second click deletes. */
  deleteConfirm: string;
  /** Stands in for a comment its author deleted. */
  deleted: string;
  /** Stands where the name was, on a comment its author deleted. */
  deletedAuthor: string;
  /** Label of the checkbox that sends a comment to the site owner only. */
  privateLabel: string;
  private: string;
  privateNote: string;
  noscript: string;
  /** Text of the link to the chimein website under the comments. */
  credit: string;
  errorTooShort: string;
  errorTooLong: string;
  errorNameRequired: string;
  errorEmailRequired: string;
  errorEmailInvalid: string;
  errorRateLimited: string;
  errorParentNotFound: string;
  errorPrivateDisabled: string;
  errorDelete: string;
  errorNetwork: string;
}

const en: Strings = {
  title: "Comments",
  empty: "No comments yet. Yours could be the first.",
  placeholder: "Write a comment",
  replyPlaceholder: "Write a reply",
  minWordsHint: "at least {n} words",
  name: "Name",
  email: "Email",
  optional: "optional",
  emailNote: "never published",
  submit: "Post comment",
  submitting: "Posting",
  reply: "Reply",
  cancel: "Cancel",
  replyingTo: "Replying to {name}",
  like: "Like",
  anonymous: "Anonymous",
  pending: "Awaiting moderation",
  pendingNote: "Only you can see this until it is approved.",
  rejected: "Not approved",
  rejectedNote: "This comment was not approved and is visible only to you.",
  dismiss: "Dismiss",
  delete: "Delete",
  deleteConfirm: "Delete for good?",
  deleted: "This comment was deleted by its author.",
  deletedAuthor: "Deleted",
  privateLabel: "Only the site owner can see this",
  private: "Private",
  privateNote: "Only you and the site owner can see this.",
  noscript: "Enable JavaScript to post a comment.",
  credit: "Made with chimein",
  errorTooShort: "Please write at least {n} words.",
  errorTooLong: "That is too long. Keep it under {n} characters.",
  errorNameRequired: "Please enter your name.",
  errorEmailRequired: "Please enter your email.",
  errorEmailInvalid: "That email address does not look right.",
  errorRateLimited: "You are posting too fast. Try again in a minute.",
  errorParentNotFound: "The comment you are replying to no longer exists.",
  errorPrivateDisabled: "Private comments are turned off here. Untick the box to post it publicly.",
  errorDelete: "Could not delete the comment. Try again.",
  errorNetwork: "Could not reach the server. Your text is still here, try again.",
};

const zh: Strings = {
  title: "评论",
  empty: "还没有评论，来写第一条吧。",
  placeholder: "写下你的评论",
  replyPlaceholder: "写下你的回复",
  minWordsHint: "至少 {n} 个字",
  name: "名字",
  email: "邮箱",
  optional: "选填",
  emailNote: "不会公开",
  submit: "发表评论",
  submitting: "发送中",
  reply: "回复",
  cancel: "取消",
  replyingTo: "回复 {name}",
  like: "赞",
  anonymous: "匿名",
  pending: "审核中",
  pendingNote: "审核通过前只有你自己能看到。",
  rejected: "未通过",
  rejectedNote: "这条评论未通过审核，只有你自己能看到。",
  dismiss: "移除",
  delete: "删除",
  deleteConfirm: "确认删除?",
  deleted: "这条评论已被作者删除。",
  deletedAuthor: "已删除",
  privateLabel: "仅站长可见",
  private: "私密",
  privateNote: "只有你和站长能看到。",
  noscript: "需要启用 JavaScript 才能发表评论。",
  credit: "由 chimein 驱动",
  errorTooShort: "至少需要 {n} 个字。",
  errorTooLong: "内容太长了，请控制在 {n} 个字符以内。",
  errorNameRequired: "请填写名字。",
  errorEmailRequired: "请填写邮箱。",
  errorEmailInvalid: "邮箱格式不正确。",
  errorRateLimited: "发送太频繁了，请一分钟后再试。",
  errorParentNotFound: "你回复的评论已不存在。",
  errorPrivateDisabled: "这里已关闭私密评论，取消勾选后可公开发表。",
  errorDelete: "删除失败，请重试。",
  errorNetwork: "无法连接服务器，内容还在，请重试。",
};

const zhTW: Strings = {
  title: "留言",
  empty: "還沒有留言，來寫第一則吧。",
  placeholder: "寫下你的留言",
  replyPlaceholder: "寫下你的回覆",
  minWordsHint: "至少 {n} 個字",
  name: "名字",
  email: "電子郵件",
  optional: "選填",
  emailNote: "不會公開",
  submit: "送出留言",
  submitting: "傳送中",
  reply: "回覆",
  cancel: "取消",
  replyingTo: "回覆 {name}",
  like: "讚",
  anonymous: "匿名",
  pending: "審核中",
  pendingNote: "審核通過前只有你自己看得到。",
  rejected: "未通過",
  rejectedNote: "這則留言未通過審核，只有你自己看得到。",
  dismiss: "移除",
  delete: "刪除",
  deleteConfirm: "確認刪除?",
  deleted: "這則留言已被作者刪除。",
  deletedAuthor: "已刪除",
  privateLabel: "僅站長可見",
  private: "私密",
  privateNote: "只有你和站長看得到。",
  noscript: "需要啟用 JavaScript 才能留言。",
  credit: "由 chimein 驅動",
  errorTooShort: "至少需要 {n} 個字。",
  errorTooLong: "內容太長了，請控制在 {n} 個字元以內。",
  errorNameRequired: "請填寫名字。",
  errorEmailRequired: "請填寫電子郵件。",
  errorEmailInvalid: "電子郵件格式不正確。",
  errorRateLimited: "傳送太頻繁了，請一分鐘後再試。",
  errorParentNotFound: "你回覆的留言已不存在。",
  errorPrivateDisabled: "這裡已關閉私密留言，取消勾選後可公開送出。",
  errorDelete: "刪除失敗，請重試。",
  errorNetwork: "無法連線到伺服器，內容還在，請重試。",
};

const ja: Strings = {
  title: "コメント",
  empty: "まだコメントはありません。最初のひとつを書いてみませんか。",
  placeholder: "コメントを書く",
  replyPlaceholder: "返信を書く",
  minWordsHint: "{n} 文字以上",
  name: "名前",
  email: "メール",
  optional: "任意",
  emailNote: "公開されません",
  submit: "コメントを送信",
  submitting: "送信中",
  reply: "返信",
  cancel: "キャンセル",
  replyingTo: "{name} への返信",
  like: "いいね",
  anonymous: "匿名",
  pending: "承認待ち",
  pendingNote: "承認されるまであなたにだけ表示されます。",
  rejected: "非承認",
  rejectedNote: "このコメントは承認されませんでした。あなたにだけ表示されています。",
  dismiss: "閉じる",
  delete: "削除",
  deleteConfirm: "本当に削除しますか?",
  deleted: "このコメントは投稿者によって削除されました。",
  deletedAuthor: "削除済み",
  privateLabel: "サイト管理者にのみ表示",
  private: "非公開",
  privateNote: "あなたとサイト管理者にのみ表示されます。",
  noscript: "コメントするには JavaScript を有効にしてください。",
  credit: "chimein で動いています",
  errorTooShort: "{n} 文字以上で入力してください。",
  errorTooLong: "長すぎます。{n} 文字以内にしてください。",
  errorNameRequired: "名前を入力してください。",
  errorEmailRequired: "メールアドレスを入力してください。",
  errorEmailInvalid: "メールアドレスの形式が正しくありません。",
  errorRateLimited: "投稿が早すぎます。1 分後にもう一度お試しください。",
  errorParentNotFound: "返信先のコメントは存在しません。",
  errorPrivateDisabled: "ここでは非公開コメントが無効です。チェックを外すと公開で投稿できます。",
  errorDelete: "削除できませんでした。もう一度お試しください。",
  errorNetwork: "サーバーに接続できません。入力内容は残っています。もう一度お試しください。",
};

export const builtinStrings = { en, zh, "zh-TW": zhTW, ja };

const byLanguage = new Map<string, Strings>(Object.entries(builtinStrings));

/** Resolves a BCP 47 tag to the closest built-in string table, falling back to English. */
export function builtinFor(locale: string): Strings {
  const tag = locale.toLowerCase();
  if (/^zh-(tw|hk|mo|hant)/.test(tag)) {
    return zhTW;
  }
  return byLanguage.get(tag.split("-")[0] ?? "en") ?? en;
}

export function format(template: string, values: Record<string, string | number>): string {
  return template.replaceAll(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
