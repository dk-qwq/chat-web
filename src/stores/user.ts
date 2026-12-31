import axios from 'axios';
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useChatStore } from './chat';
import { API_CONFIG } from '@/constants/api';

export const useUserStore = defineStore('user', () => {
    const userId = ref<number>()
    const userName = ref<string>('')

    const isLoggedIn = computed(() => !!userName.value)

    function setUser(name: string, id: number) {
        userId.value = id
        userName.value = name

        const chatStore = useChatStore()
        void chatStore.initchat()
    }
    function clearUser() {
        userId.value = undefined
        useChatStore().reset()
        userName.value = ''
    }

    async function fetchMe() {
        try {
            const response = await axios.get('/api/me', { timeout: API_CONFIG.TIMEOUT })

            setUser(response.data.user_name, response.data.user_id);
        } catch (error) {
            clearUser();
        }
    }

    return { userId, userName, isLoggedIn, setUser, clearUser, fetchMe };
})