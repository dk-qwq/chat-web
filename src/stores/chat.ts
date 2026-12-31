import type { Message } from "@/type/message"
import { defineStore } from "pinia"
import { ref } from "vue"
import { ChatWebsocket } from "@/services/chatSocket"
import { mergeMessages } from "@/utils/message"
import { getInvites, inviteMember, acceptInvite, getRooms, createRoom, fetchMessages, PAGE, type Room, type Cursor } from "@/services/chatApi"

export const useChatStore = defineStore('chat', () => {
    let ws: ChatWebsocket | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let epoch = 0
    let generation = 0
    let syncing = false
    let resume: Cursor | undefined
    const pending = new Map<string, string>()
    const invites = ref<Room[]>([])
    const notice = ref('')
    const rooms = ref<Room[]>([])
    const active = ref<number>()
    const busy = ref(false)
    const error = ref('')
    const connected = ref(false)
    const messageList = ref<Message[]>([])

    function leave() {
        ++epoch
        ++generation
        resume = undefined
        syncing = false
        pending.clear()
        notice.value = ''
        clearTimeout(retry)
        ws?.disconnect()
        ws = undefined
        connected.value = busy.value = false
        active.value = undefined
        messageList.value = []
        error.value = ''
    }

    function reset() {
        leave()
        rooms.value = []
        invites.value = []
    }

    async function load(cursor?: Cursor) {
        const id = active.value
        if (id === undefined) return
        const turn = epoch
        const attempt = generation
        try {
            // Walk an offline gap using the page cursor, even if live messages arrive.
            while (turn === epoch) {
                const page = await fetchMessages(id, cursor)
                if (turn !== epoch || generation !== attempt) return false
                messageList.value = mergeMessages(messageList.value, page.filter(m => m.room_id === id))
                const last = page.at(-1)?.id
                if (!cursor || !('after_id' in cursor) || page.length < PAGE ||
                    last === undefined || last < cursor.after_id || last === 0xffffffff) break
                cursor = { after_id: last + 1 }
            }
            return true
        } catch {
            if (turn === epoch && generation === attempt) error.value = '获取消息失败，等待重试'
            return false
        }
    }

    function loadOlderMessages() {
        const id = messageList.value[0]?.id
        if (id && id > 1) return load({ before_id: id - 1 })
    }

    function loadNewerMessages() {
        if (syncing || !connected.value) return
        const id = messageList.value.at(-1)?.id
        if (id === undefined) return load()
        if (id < 0xffffffff) return load({ after_id: id + 1 })
    }

    function selectRoom(id: number) {
        if (busy.value || !rooms.value.some(r => r.id === id)) return
        leave()
        active.value = id
        const turn = epoch
        const socket = new ChatWebsocket(`/api/rooms/${id}/ws?sync=1`)
        ws = socket
        // Subscribe before reading history. Only a completed page walk advances recovery.
        async function recover(attempt: number) {
            const ok = await load(resume)
            if (turn !== epoch || attempt !== generation) return
            if (!ok) {
                retry = setTimeout(() => void recover(attempt), 1500)
                return
            }
            syncing = false
            error.value = ''
        }
        socket.onmessage = (ev) => {
            if (turn !== epoch) return
            try {
                const m = JSON.parse(ev.data) as Message & {
                    event?: string; error?: string; client_message_id?: string
                }
                if (m.event === 'ready') {
                    connected.value = true
                    syncing = true
                    error.value = ''
                    for (const frame of pending.values()) socket.send(frame)
                    void recover(++generation)
                    return
                }
                if (m.error === 'id_conflict' && m.client_message_id) {
                    pending.delete(m.client_message_id)
                    notice.value = '消息编号冲突，请核对消息后重发'
                    return
                }
                if (m.room_id !== id) return
                if (m.client_message_id) pending.delete(m.client_message_id)
                messageList.value = mergeMessages(messageList.value, [m])
            } catch { error.value = '消息格式错误' }
        }
        socket.onclose = () => {
            if (turn !== epoch) return
            clearTimeout(retry)
            ++generation
            if (!syncing) {
                const high = messageList.value.at(-1)?.id ?? 0
                resume = { after_id: Math.min(high + 1, 0xffffffff) }
            }
            connected.value = false
            error.value = '连接中断，正在重连'
            retry = setTimeout(() => { if (turn === epoch) socket.connect() }, 3000)
        }
        socket.connect()
    }

    async function initchat() {
        reset()
        busy.value = true
        const turn = epoch
        try {
            const list = await getRooms()
            if (turn !== epoch) return
            rooms.value = list
            busy.value = false
            if (list[0]) selectRoom(list[0].id)
            void refreshInvites()
        } catch {
            if (turn === epoch) {
                error.value = '获取房间失败，请刷新'
                busy.value = false
            }
        }
    }

    async function create(name: string) {
        if (busy.value || !name.trim()) return false
        const turn = epoch
        busy.value = true
        try {
            const room = await createRoom(name.trim())
            if (turn !== epoch) return false
            rooms.value.push(room)
            busy.value = false
            selectRoom(room.id)
            return true
        } catch {
            if (turn === epoch) {
                error.value = '创建失败，请检查房间名后重试'
                busy.value = false
            }
            return false
        }
    }

    async function refreshInvites() {
        const turn = epoch
        try {
            const list = await getInvites()
            if (turn === epoch) invites.value = list
        } catch {
            if (turn === epoch) notice.value = '邀请列表加载失败，请刷新'
        }
    }

    async function invite(name: string) {
        if (active.value === undefined || !name.trim()) return
        const turn = epoch
        try {
            await inviteMember(active.value, name.trim())
            if (turn === epoch) notice.value = '邀请已提交，对方可刷新邀请列表'
        } catch {
            if (turn === epoch) notice.value = '邀请失败'
        }
    }

    async function join(id: number) {
        if (busy.value) return
        const turn = epoch
        busy.value = true
        try {
            await acceptInvite(id)
            const list = await getRooms()
            if (turn !== epoch) return
            rooms.value = list
            invites.value = invites.value.filter(r => r.id !== id)
            busy.value = false
            selectRoom(id)
        } catch {
            if (turn === epoch) {
                notice.value = '加入失败，请重试'
                busy.value = false
            }
        }
    }

    function sendMessage(content: string) {
        if (!connected.value || !content.trim() || ws?.readyState !== WebSocket.OPEN) return false
        if (pending.size >= 20) {
            notice.value = '仍有消息待确认，请稍后再发'
            return false
        }
        const key = Array.from(crypto.getRandomValues(new Uint8Array(16)),
            n => n.toString(16).padStart(2, '0')).join('')
        const frame = JSON.stringify({ content, client_message_id: key })
        pending.set(key, frame)
        ws.send(frame)
        return true
    }

    return { invites, notice, invite, join, refreshInvites, rooms, active, busy, error, create, selectRoom, connected, messageList, initchat,
        reset, sendMessage, loadOlderMessages, loadNewerMessages }
})
