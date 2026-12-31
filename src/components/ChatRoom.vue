<template>
    <div class="chat-wrapper">
        <div class="chat-header">
            <h1 class="title">💬 聊天室</h1>
            <select v-if="rooms.length" aria-label="切换房间" :disabled="busy" :value="active"
                @change="chatStore.selectRoom(Number(($event.target as HTMLSelectElement).value))">
                <option v-for="room in rooms" :key="room.id" :value="room.id">{{ room.name }}</option>
            </select>
            <input v-model="roomName" data-test="room-name" placeholder="新房间名" aria-label="新房间名" :disabled="busy" />
            <button type="button" data-test="create-room" :disabled="busy || !roomName.trim()" @click="create">创建房间</button>
            <div>
                <template v-if="active">
                    <input v-model="recipient" placeholder="受邀用户名" aria-label="受邀用户名" />
                    <button type="button" :disabled="busy || !recipient.trim()" @click="chatStore.invite(recipient)">邀请</button>
                </template>
                <button type="button" :disabled="busy" @click="chatStore.refreshInvites">刷新邀请</button>
                <button v-for="room in invites" :key="room.id" type="button" :disabled="busy"
                    @click="chatStore.join(room.id)">加入 {{ room.name }}</button>
                <div v-if="notice" role="status">{{ notice }}</div>
            </div>
            <div v-if="error" role="status">{{ error }}</div>
        </div>

        <div class="chat-body">
            <MessageList ref="messageListRef" :messages="messageList" @load-newer-messages="loadNewerMsg"
                @load-older-messages="loadOlderMsg" />
        </div>

        <div class="chat-footer">
            <input v-model="content" :disabled="!connected" type="text" placeholder="输入消息..." />
            <button :disabled="!connected || !content.trim()" @click="sendMsg"> 发送 </button>
        </div>
    </div>
</template>

<script setup lang="ts">

import MessageList from './MessageList.vue';
import { nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useChatStore } from '@/stores/chat.ts';
import { storeToRefs } from 'pinia';

const chatStore = useChatStore()

const { messageList, invites, notice, rooms, active, busy, connected, error } = storeToRefs(chatStore)
const roomName = ref('')
const recipient = ref('')
const create = async () => {
    if (await chatStore.create(roomName.value)) roomName.value = ''
}

const content = ref<string>('')

const messageListRef = useTemplateRef<InstanceType<typeof MessageList>>('messageListRef')

const sendMsg = async () => {
    if (!chatStore.sendMessage(content.value)) {
        return
    }

    paddingScrollToBottom.value = true

    content.value = ""
}

const scrollToBottomSync = async (behavior?: ScrollBehavior) => {
    await nextTick()
    messageListRef.value?.scrollToBottom(behavior)
}

const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming

// TODO: fix scrollBottom where reload
// navEntry.type !== "reload"
const needInitialScroll = ref<boolean>(true)

const paddingScrollToBottom = ref<boolean>(false)
watch(active, () => {
    recipient.value = ''
    content.value = ''
    needInitialScroll.value = true
})



const loadOlderMsg = async () => {
    if (messageListRef.value == null) return
    if (messageList.value.length == 0) return

    const oldScrollTop = messageListRef.value.getScrollTop()
    const oldScrollHeight = messageListRef.value.getScrollHeight()

    await chatStore.loadOlderMessages()

    const newScrollHeight = messageListRef.value.getScrollHeight()
    messageListRef.value.scrollTo(
        oldScrollTop +
        (newScrollHeight - oldScrollHeight)
    )
}

const loadNewerMsg = () => {
    if (messageList.value.length == 0) return

    chatStore.loadNewerMessages()
}


watch(
    () => messageList.value.length,
    async (newLen, oldLen) => {
        if (!newLen) return
        if (needInitialScroll.value) {
            await scrollToBottomSync()
        } else if (paddingScrollToBottom.value || messageListRef.value?.getIsAtBottom()) {
            await scrollToBottomSync('smooth')
        }

        needInitialScroll.value = false
        paddingScrollToBottom.value = false
    },
    { flush: "post" }
)

</script>

<style scoped>
.chat-wrapper {
    display: flex;
    flex-direction: column;
    height: 100vh;
    /* 撑满屏幕，也可以改成固定高度如 600px */
    max-width: 600px;
    margin: 0 auto;
    background: #f5f6fa;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
    border-radius: 12px;
    overflow: hidden;
    /* 圆角剪切 */
}

/* 头部 */
.chat-header {
    flex-shrink: 0;
    padding: 16px;
    background: #fff;
    border-bottom: 1px solid #eee;
    text-align: center;
}

.title {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
}

/* 消息滚动区 */
.chat-body {
    flex: 1;
    min-height: 0;
    padding: 16px;
    padding-right: 5px;
}

/* 底部输入区 */
.chat-footer {
    flex-shrink: 0;
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    background: #fff;
    border-top: 1px solid #eee;
}

.chat-footer input {
    flex: 1;
    padding: 8px 12px;
    border: 1px solid #ddd;
    border-radius: 20px;
    outline: none;
    font-size: 14px;
}

.chat-footer button {
    padding: 8px 16px;
    background: #4f6ef7;
    color: #fff;
    border: none;
    border-radius: 20px;
    cursor: pointer;
    font-size: 14px;
}
</style>