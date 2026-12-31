import { API_CONFIG } from "@/constants/api"
import type { Message } from "@/type/message"
import axios from "axios"

export type Room = { id: number; name: string }
export type Cursor = { before_id: number } | { after_id: number }
export const PAGE = 20
const timeout = API_CONFIG.TIMEOUT

export async function getRooms() {
    const { data } = await axios.get<{ items: Room[] }>('/api/rooms', { timeout })
    return data.items
}

export async function createRoom(room_name: string) {
    const { data } = await axios.post<Room>('/api/rooms', { room_name }, { timeout })
    return data
}

export async function fetchMessages(room: number, cursor?: Cursor) {
    const { data } = await axios.get<{ messages: Message[] }>(`/api/rooms/${room}/messages`, {
        params: { limit: PAGE, ...cursor }, timeout,
    })
    return data.messages
}

export async function getInvites() {
    const { data } = await axios.get<{ items: Room[] }>('/api/invites', { timeout })
    return data.items
}

export async function inviteMember(id: number, user_name: string) {
    await axios.post(`/api/rooms/${id}/invites`, { user_name }, { timeout })
}

export async function acceptInvite(id: number) {
    await axios.post(`/api/invites/${id}/accept`, {}, { timeout })
}
