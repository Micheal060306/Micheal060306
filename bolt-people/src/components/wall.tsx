"use client";
import { useState, useTransition } from "react";
import { Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import { addComment, createPost, deletePost, toggleLike } from "@/app/actions/workspace";
import { ActionForm, Submit } from "./action-form";
import { Avatar, Empty, cx } from "./ui";

export type WallPost = {
  id: string; author: string; photo: string | null; designation: string; where: string; body: string; when: string; liked: boolean; likes: number; mine: boolean;
  comments: { id: string; author: string; photo: string | null; body: string; when: string }[];
};

export function Wall({ posts, departmentId, placeholder }: { posts: WallPost[]; departmentId?: string | null; placeholder?: string }) {
  return (
    <div className="space-y-4">
      {departmentId !== undefined && (
        <div className="card p-4">
          <ActionForm action={createPost} resetOnSuccess className="space-y-2">
            {departmentId && <input type="hidden" name="departmentId" value={departmentId} />}
            <textarea name="body" rows={2} required className="input resize-none" placeholder={placeholder ?? "Share an update — use @Name to mention a colleague"} />
            <div className="flex justify-end"><Submit className="btn-sm"><Send size={14} /> Post</Submit></div>
          </ActionForm>
        </div>
      )}
      {posts.length === 0 && <div className="card"><Empty title="No posts yet" hint="Start the conversation." /></div>}
      {posts.map((p) => <PostCard key={p.id} p={p} />)}
    </div>
  );
}

function PostCard({ p }: { p: WallPost }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(p.comments.length > 0 && p.comments.length <= 2);
  const [text, setText] = useState("");
  const body = p.body.split(/(@[\w.\- ]+?(?=\s|$|[,.!?]))/g).map((part, i) => part.startsWith("@") ? <b key={i} className="text-brand-600">{part}</b> : part);
  return (
    <article className="card p-5">
      <header className="flex items-start gap-3">
        <Avatar name={p.author} photo={p.photo} size={40} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{p.author}</div>
          <div className="text-xs text-muted">{p.designation} · {p.where} · {p.when}</div>
        </div>
        {p.mine && <button onClick={() => confirm("Delete this post?") && start(() => deletePost(p.id))} className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-500" aria-label="Delete post"><Trash2 size={15} /></button>}
      </header>
      <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{body}</p>
      <div className="mt-3 flex gap-4 border-t border-line pt-3 text-sm">
        <button disabled={pending} onClick={() => start(() => toggleLike(p.id))} className={cx("flex items-center gap-1.5 font-semibold", p.liked ? "text-red-500" : "text-muted hover:text-ink")}>
          <Heart size={16} fill={p.liked ? "currentColor" : "none"} /> {p.likes || ""} Like
        </button>
        <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 font-semibold text-muted hover:text-ink"><MessageCircle size={16} /> {p.comments.length || ""} Comment</button>
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          {p.comments.map((c) => (
            <div key={c.id} className="flex gap-2">
              <Avatar name={c.author} photo={c.photo} size={28} />
              <div className="rounded-2xl bg-canvas px-3 py-2 text-sm"><b>{c.author}</b> <span className="text-xs text-muted">{c.when}</span><div>{c.body}</div></div>
            </div>
          ))}
          <form onSubmit={(e) => { e.preventDefault(); const t = text; setText(""); start(() => addComment(p.id, t)); }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a comment" className="input py-2 text-sm" />
            <button disabled={!text.trim() || pending} className="btn-primary btn-sm">Reply</button>
          </form>
        </div>
      )}
    </article>
  );
}
