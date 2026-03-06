<template>
<v-dialog v-model="isDialogVisible" max-width="600px" max-height="400px">
    <v-card>
        <v-card-title>Session Timeout</v-card-title>
        <v-card-text>
            <div class="session-timeout-warning">
                <p>You've been inactive for a while. For your security, we'll log you out in <span>{{ countdown }}</span> seconds.</p>
            </div>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn @click="stayLoggedIn">Stay Logged In</v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import store from '@/store';

export default {
    data() {
        return {
            countdown: 180, // 3 minutes
            intervalId: null,
        };
    },
    methods: {
        stayLoggedIn() {
            store.dispatch('hideSessionWarning');
            this.resetTimer();
        },
        startCountdown() {
            this.intervalId = setInterval(() => {
                if (this.countdown > 0) {
                    this.countdown--;
                } else {
                    this.resetTimer();
                }
            }, 1000);
        },
        resetTimer() {
            this.countdown = 180;
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    },
    computed: {
        isDialogVisible() {
            return this.$store.state.showSessionWarning;
        }
    },
    watch: {
        isDialogVisible(newVal) {
            if (newVal) {
                this.startCountdown();
            } else {
                this.resetTimer();
            }
        }
    },
    mounted() {
        if (this.isDialogVisible) {
            this.startCountdown();
        }
    },
    beforeDestroy() {
        clearInterval(this.intervalId);
    }
};
</script>
