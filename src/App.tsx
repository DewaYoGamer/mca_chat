import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

type Role = 'user' | 'assistant'

type MessageStatus = 'pending' | 'error'

type ChatMessage = {
  id: string
  role: Role
  content: string
  status?: MessageStatus
}

const defaultApiUrl = import.meta.env.VITE_CHAT_API_URL ?? ''
const defaultApiKey = import.meta.env.VITE_CHAT_API_KEY ?? ''

const welcomeMessage: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Halo! Aku siap bantu. Isi endpoint API di panel kanan, lalu kirim pesan pertama.'
}

const createId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`

const extractReply = (data: unknown): string | null => {
  if (!data) return null
  if (typeof data === 'string') return data
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0] as Record<string, unknown>
    const output = first.output ?? first.reply ?? first.message ?? first.text
    if (typeof output === 'string') return output
    if (Array.isArray(output)) return output.filter(Boolean).join('\n')
  }
  if (typeof data !== 'object') return null

  const record = data as Record<string, unknown>
  const direct =
    record.reply ??
    record.message ??
    record.answer ??
    record.result ??
    record.text ??
    record.output

  if (typeof direct === 'string') return direct

  const nested = record.data as Record<string, unknown> | undefined
  if (nested && typeof nested.reply === 'string') return nested.reply

  const choices = record.choices as Array<Record<string, unknown>> | undefined
  if (Array.isArray(choices) && choices[0]) {
    const first = choices[0]
    const message = first.message as Record<string, unknown> | undefined
    if (message && typeof message.content === 'string') return message.content
    if (typeof first.text === 'string') return first.text
  }

  return null
}

function App() {
  const [apiUrl, setApiUrl] = useState(defaultApiUrl)
  const [apiKey, setApiKey] = useState(defaultApiKey)
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMessage])
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending])

  const status = useMemo(() => {
    if (!apiUrl.trim()) {
      return {
        label: 'Butuh endpoint',
        detail: 'Isi endpoint API agar chat bisa mengirim pesan.',
        color: '#f59e0b'
      }
    }
    if (error) {
      return { label: 'Ada masalah', detail: error, color: '#e11d48' }
    }
    if (isSending) {
      return {
        label: 'Mengirim',
        detail: 'Menunggu respons dari API.',
        color: '#1f9ea4'
      }
    }
    return {
      label: 'Siap',
      detail: `POST ke ${apiUrl}`,
      color: '#1f9ea4'
    }
  }, [apiUrl, error, isSending])

  const sendMessage = async () => {
    const trimmed = input.trim()
    if (!trimmed || isSending) return

    if (!apiUrl.trim()) {
      setError('Endpoint API belum diisi.')
      return
    }

    const userMessage: ChatMessage = {
      id: createId(),
      role: 'user',
      content: trimmed
    }

    const assistantMessage: ChatMessage = {
      id: createId(),
      role: 'assistant',
      content: '',
      status: 'pending'
    }

    setMessages((prev) => [...prev, userMessage, assistantMessage])
    setInput('')
    setError(null)
    setIsSending(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey.trim()
            ? { Authorization: `Bearer ${apiKey.trim()}` }
            : {})
        },
        body: JSON.stringify({ message: trimmed }),
        signal: controller.signal
      })

      const rawText = await response.text()
      let data: unknown = null

      if (rawText) {
        try {
          data = JSON.parse(rawText)
        } catch {
          data = null
        }
      }

      if (!response.ok) {
        const fallback = extractReply(data) ?? rawText
        throw new Error(fallback || 'Respons API gagal diproses.')
      }

      const reply = extractReply(data) ?? rawText

      if (!reply) {
        throw new Error('Respon API tidak berisi teks yang bisa ditampilkan.')
      }

      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantMessage.id
            ? { ...message, content: reply, status: undefined }
            : message
        )
      )
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError'
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menghubungi API.'
      const finalMessage = isAbort ? 'Permintaan dibatalkan.' : message

      setMessages((prev) =>
        prev.map((item) =>
          item.id === assistantMessage.id
            ? { ...item, content: finalMessage, status: 'error' }
            : item
        )
      )
      setError(finalMessage)
    } finally {
      setIsSending(false)
      abortRef.current = null
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void sendMessage()
  }

  const handleReset = () => {
    setMessages([welcomeMessage])
    setInput('')
    setError(null)
    abortRef.current?.abort()
  }

  return (
    <div className="min-h-screen page-bg text-[15px] sm:text-base">
      <div className="mx-auto w-full max-w-6xl px-6 pb-16 pt-12">
        <header className="fade-up">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-2xl">
              <h1 className="text-xl uppercase tracking-[0.35em] text-(--accent-2)">
                CHAT RAG
              </h1>
            </div>
          </div>
        </header>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="panel fade-up delay-2 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-(--font-display) text-(--ink)">
                  Percakapan
                </h2>
                <p className="text-sm text-(--muted)">
                  Kirim pesan dan lihat respons API secara real-time.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-ghost cursor-pointer"
                  onClick={handleReset}
                >
                  Bersihkan
                </button>
              </div>
            </div>

            <div className="chat-scroll mt-6 h-[380px] overflow-y-auto pr-2 sm:h-[430px]">
              <div className="space-y-4">
                {messages.map((message) => {
                  const isUser = message.role === 'user'
                  const isError = message.status === 'error'
                  return (
                    <div
                      key={message.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm sm:text-[15px] ${
                          isUser
                            ? 'bg-(--ink) text-white'
                            : isError
                              ? 'border border-rose-200 bg-rose-50 text-rose-700'
                              : 'border border-(--border) bg-white/80 text-(--ink)'
                        }`}
                      >
                        <div className="mb-2 text-[10px] uppercase tracking-[0.3em] text-(--muted)">
                          {isUser ? 'Kamu' : 'Bot'}
                        </div>
                        {message.status === 'pending' ? (
                          <div className="typing-dots">
                            <span />
                            <span />
                            <span />
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap">{message.content}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
                <div ref={endRef} />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3">
              <div className="rounded-2xl border border-(--border) bg-white/80 p-3 shadow-sm">
                <textarea
                  className="min-h-[96px] w-full resize-none bg-transparent text-sm text-(--ink) outline-none"
                  placeholder="Tulis pesan kamu di sini..."
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void sendMessage()
                    }
                  }}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div />
                  <button
                    type="submit"
                    className="btn btn-primary cursor-pointer"
                    disabled={isSending || !input.trim()}
                  >
                    Kirim
                  </button>
                </div>
              </div>
              <p className="text-xs text-(--muted)">
                Enter untuk kirim, Shift+Enter untuk baris baru.
              </p>
            </form>
          </section>

          <aside className="space-y-6">
            <section className="panel fade-up delay-2 p-6">
              <h3 className="text-base font-(--font-display) text-(--ink)">
                Pengaturan API
              </h3>
              <p className="mt-2 text-sm text-(--muted)">
                Endpoint ini akan menerima POST JSON dan mengembalikan teks
                balasan.
              </p>
              <div className="mt-4 flex items-start gap-3 rounded-2xl border border-(--border) bg-white/80 px-4 py-3">
                <span
                  className="mt-1 h-3 w-3 rounded-full"
                  style={{ background: status.color }}
                />
                <div>
                  <p className="text-sm font-medium text-(--ink)">
                    {status.label}
                  </p>
                  <p className="text-xs text-(--muted)">{status.detail}</p>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                <label className="block text-xs uppercase tracking-[0.25em] text-(--muted)">
                  Endpoint
                </label>
                <input
                  className="input-field"
                  placeholder="https://api.domain.com/chat"
                  value={apiUrl}
                  onChange={(event) => setApiUrl(event.target.value)}
                />
                <label className="block text-xs uppercase tracking-[0.25em] text-(--muted)">
                  Bearer Token (opsional)
                </label>
                <input
                  className="input-field"
                  type="password"
                  placeholder="Token rahasia"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
              </div>
            </section>

            <section className="panel fade-up delay-3 p-6">
              <h3 className="text-base font-(--font-display) text-(--ink)">
                Format request
              </h3>
              <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-(--border) bg-white/70 p-4 text-xs text-(--ink)">
{`{
  "message": "Halo!"
}`}
              </pre>
              <p className="mt-3 text-xs text-(--muted)">
                API sebaiknya membalas JSON dengan field <code>output</code>.
              </p>
              <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-(--border) bg-white/70 p-4 text-xs text-(--ink)">
{`{
  "output": "Halo! Ada yang bisa saya bantu?"
}`}
              </pre>
            </section>
          </aside>
        </div>
      </div>
    </div>
  )
}

export default App
