export class ChatWebsocket {
    private ws: WebSocket | null = null
    private url: string

    constructor(url: string) {
        this.url = url
    }

    public onopen?: () => void
    public onclose?: () => void
    public onerror?: (err: Event) => void

    public onmessage?: (event: MessageEvent) => void

    connect() {
        const state = this.ws?.readyState;
        if (state == WebSocket.CONNECTING || state == WebSocket.OPEN) return

        const socket = new WebSocket(this.url)
        this.ws = socket

        socket.onopen = () => {
            if (this.ws === socket) this.onopen?.()
        }

        socket.onmessage = (event: MessageEvent) => {
            if (this.ws === socket) this.onmessage?.(event)
        }

        socket.onclose = () => {
            if (this.ws === socket) this.onclose?.()
        }

        socket.onerror = (err: Event) => {
            if (this.ws === socket) this.onerror?.(err)
        }
    }

    disconnect() {
        this.ws?.close()
        this.ws = null
    }

    send(data: string) {
        if (this.ws?.readyState == WebSocket.OPEN) {
            this.ws.send(data)
        }
    }

    get readyState() {
        return this.ws?.readyState
    }
}