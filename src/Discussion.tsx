import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { MessageSquare, RefreshCw, Reply, Send, X } from 'lucide-react'
import { discussionLimit, type DiscussionPost, type Entry } from '../shared'
import type { Lab } from './components'
import { author, avatar, date, errorMessage, request, t } from './data'
import './discussion.css'

type Props = { lab: Lab; entry: Entry }

export function Discussion({ lab, entry }: Props) {
  if (entry.kind !== 'experiment') return null
  return <Thread key={entry.id + ':' + lab.data.user} lab={lab} entry={entry} />
}

function Thread({ lab, entry }: Props) {
  const prefix = useId()
  const input = useRef<HTMLTextAreaElement>(null)
  const [parentId, setParentId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [confirmed, setConfirmed] = useState<DiscussionPost[]>([])
  const [busy, setBusy] = useState<'post' | 'refresh' | null>(null)
  const [notice, setNotice] = useState<'posted' | 'refreshed' | null>(null)
  const [failure, setFailure] = useState<{ action: 'post' | 'refresh'; message: string } | null>(null)

  // Keep confirmed writes visible even if fetching the next snapshot fails.
  const posts = useMemo(() => {
    const byId = new Map<string, DiscussionPost>()
    for (const post of lab.data.discussions ?? []) {
      if (post.entryId === entry.id) byId.set(post.id, post)
    }
    for (const post of confirmed) {
      if (post.entryId === entry.id && !byId.has(post.id)) byId.set(post.id, post)
    }
    return byId
  }, [lab.data.discussions, entry.id, confirmed])

  const parent = parentId ? posts.get(parentId) : undefined
  const key = parentId ?? ''
  const draft = drafts[key] ?? ''
  const body = draft.trim()
  const overLimit = body.length > discussionLimit
  const canPost = !!body && !overLimit && (!parentId || !!parent)

  function compose(id: string | null) {
    setParentId(id)
    setNotice(null)
    setFailure(null)
    input.current?.focus({ preventScroll: true })
    input.current?.scrollIntoView({ block: 'center' })
  }

  async function refresh(afterPost = false) {
    if (!afterPost) {
      setNotice(null)
      setFailure(null)
      setBusy('refresh')
    }
    try {
      await lab.reload()
      if (!afterPost) setNotice('refreshed')
    } catch (err) {
      setFailure({ action: 'refresh', message: String(err instanceof Error ? err.message : err) })
    } finally {
      setBusy(null)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !canPost) return
    setNotice(null)
    setFailure(null)
    setBusy('post')
    try {
      const post = await request<DiscussionPost>('discussions', 'POST', {
        entryId: entry.id,
        parentId,
        body,
      })
      setConfirmed((previous) => [...previous, post])
      setDrafts((previous) => ({ ...previous, [key]: '' }))
      setParentId(null)
      setNotice('posted')
    } catch (err) {
      setFailure({ action: 'post', message: String(err instanceof Error ? err.message : err) })
      setBusy(null)
      return
    }
    await refresh(true)
  }

  function quote(post: DiscussionPost) {
    const text = Array.from(post.body.replace(/\s+/g, ' '))
    return (
      <button
        className="discussion-quote"
        type="button"
        onClick={() => {
          const original = document.getElementById(prefix + post.id)
          original?.focus({ preventScroll: true })
          original?.scrollIntoView({ block: 'center' })
        }}
      >
        <span>
          {t('En respuesta a', 'In reply to', 'Antwort auf den Beitrag von')}{' '}
          <strong>{author(post.author)}</strong>
        </span>
        <span dir="auto">
          {text.slice(0, 140).join('')}
          {text.length > 140 && '…'}
        </span>
      </button>
    )
  }

  return (
    <section className="discussion" aria-labelledby={prefix + 'heading'}>
      <div className="discussion-bar">
        <h3 id={prefix + 'heading'}>
          <MessageSquare size={18} aria-hidden />{' '}
          {t('Discusión de la prueba', 'Test discussion', 'Diskussion zum Test')} · {posts.size}
        </h3>
        <button
          className="link discussion-refresh"
          type="button"
          disabled={!!busy}
          onClick={() => refresh()}
        >
          <RefreshCw aria-hidden />
          {busy === 'refresh'
            ? t('Actualizando…', 'Refreshing…', 'Aktualisierung…')
            : t('Actualizar', 'Refresh', 'Aktualisieren')}
        </button>
      </div>
      <small>
        {t(
          'Los editores y quienes revisan esta prueba ven tu correo y tus comentarios. Comentar no equivale a aprobar.',
          'Editors and reviewers of this test see your email and comments. Comments do not count as approvals.',
          'Redaktion und Gutachter dieses Tests sehen deine E-Mail-Adresse und deine Kommentare. Ein Kommentar ist keine Freigabe.',
        )}
      </small>
      {posts.size > 0 && (
        <ol className="discussion-posts">
          {Array.from(posts.values(), (post) => {
            const original = post.parentId ? posts.get(post.parentId) : undefined
            return (
              <li
                className="discussion-post"
                key={post.id}
                data-post-id={post.id}
                id={prefix + post.id}
                tabIndex={-1}
              >
                <div className="discussion-author" id={prefix + 'author-' + post.id}>
                  <span aria-hidden>{avatar(post.author)}</span>
                  <strong>{author(post.author)}</strong>
                  <time dateTime={post.createdAt}>{date(post.createdAt, true)}</time>
                </div>
                {original && quote(original)}
                <p dir="auto">{post.body}</p>
                <button
                  className="link discussion-reply"
                  type="button"
                  aria-describedby={prefix + 'author-' + post.id}
                  onClick={() => compose(post.id)}
                  disabled={!!busy}
                >
                  <Reply aria-hidden />
                  {t('Responder', 'Reply', 'Antworten')}
                  {post.id !== parentId && drafts[post.id]?.trim() && (
                    <small>· {t('Borrador', 'Draft', 'Entwurf')}</small>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <form className="discussion-form" onSubmit={submit}>
        {parent && (
          <div className="discussion-target" id={prefix + 'target'}>
            {quote(parent)}
            <button
              className="icon"
              type="button"
              disabled={!!busy}
              onClick={() => compose(null)}
              aria-label={t('Cancelar respuesta', 'Cancel reply', 'Antwort abbrechen')}
            >
              <X aria-hidden />
            </button>
          </div>
        )}
        <label>
          {parent ? t('Respuesta', 'Reply', 'Antwort') : t('Comentario', 'Comment', 'Kommentar')}
          <textarea
            rows={3}
            ref={input}
            dir="auto"
            required
            value={draft}
            readOnly={busy === 'post'}
            aria-describedby={parent ? prefix + 'target ' + prefix + 'length' : prefix + 'length'}
            aria-invalid={overLimit}
            onChange={(event) => {
              setDrafts({ ...drafts, [key]: event.target.value })
              setNotice(null)
              setFailure(null)
            }}
          />
        </label>
        <div className="discussion-bar">
          <small id={prefix + 'length'} className={overLimit ? 'discussion-over-limit' : undefined}>
            {body.length} / {discussionLimit}
          </small>
          <button className="primary" type="submit" disabled={!!busy || !canPost}>
            <Send aria-hidden />
            {busy === 'post'
              ? t('Publicando…', 'Posting…', 'Wird gesendet…')
              : parent
                ? t('Publicar respuesta', 'Post reply', 'Antwort senden')
                : t('Publicar comentario', 'Post comment', 'Kommentar senden')}
          </button>
        </div>
        <small role="status">
          {notice === 'posted' && t('Comentario publicado.', 'Comment posted.', 'Kommentar gesendet.')}
          {notice === 'refreshed' &&
            t('Discusión actualizada.', 'Discussion refreshed.', 'Diskussion aktualisiert.')}
        </small>
        {failure && (
          <div role="alert">
            {errorMessage(failure.message)}{' '}
            {failure.action === 'post'
              ? t(
                  'Conservamos tu borrador. Actualizá la discusión antes de volver a publicar.',
                  'Your draft is still here. Refresh the discussion before posting again.',
                  'Dein Entwurf bleibt erhalten. Aktualisiere die Diskussion vor dem erneuten Senden.',
                )
              : t(
                  'Volvé a actualizar la discusión para ver todos los comentarios.',
                  'Refresh the discussion again to see all comments.',
                  'Aktualisiere die Diskussion erneut, um alle Kommentare zu sehen.',
                )}
            <button type="button" className="link" onClick={() => refresh()} disabled={!!busy}>
              <RefreshCw aria-hidden />
              {t('Actualizar discusión', 'Refresh discussion', 'Diskussion aktualisieren')}
            </button>
          </div>
        )}
      </form>
    </section>
  )
}
