export interface Message {
    id: number;
    room_id: number;
    user_id: number;
    user_name: string;
    content: string;
    timestamp: number;
}
