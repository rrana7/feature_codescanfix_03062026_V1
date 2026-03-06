<template>
<v-container class="d-flex justify-center align-center fill-height">
    <v-card class="elevation-12" width="510">
        <v-tabs v-model="tab" background-color="transparent" center-active grow @click="resetForm">
            <v-tab :key="'login'" :value="'login'">Login</v-tab>
            <v-tab :key="'register'" :value="'register'">Register</v-tab>
            <v-tab :key="'reset'" :value="'reset'">Reset Password</v-tab>
        </v-tabs>

        <v-tabs-window class="pa-2" v-model="tab">
            <v-tabs-window-item :key="'login'" :value="'login'">
                <v-card-text>
                    <v-form ref="loginForm">
                        <div @keyup.enter="userLogin">
                            <v-label class="mb-2">Username <span class="mx-1 text-red">*</span></v-label>
                            <v-text-field name="usernameEmail" v-model="usernameEmail" label="" required variant="outlined"></v-text-field>

                            <v-label class="mb-2">Password <span class="mx-1 text-red">*</span></v-label>
                            <v-text-field name="password" v-model="password" label="" type="password" required variant="outlined"></v-text-field>
                        </div>
                    </v-form>
                    <v-alert v-if="formStatus.login.showError" density="compact" :text="formStatus.login.errorText" type="error"></v-alert>
                </v-card-text>
                <v-card-actions>
                    <v-btn @click="userLogin" class="ml-auto">LOG IN</v-btn>
                </v-card-actions>
            </v-tabs-window-item>

            <v-tabs-window-item :key="'register'" :value="'register'">
                <v-card-text>
                    <v-form ref="registerForm">
                        <div @keyup.enter="registerUser">
                            <v-label class="mb-2">
                                Username <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.username">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="username" v-model="username" label="" @input="filterInputField($event, 'username')" required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                Email <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.email">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="email" v-model="email" label="" @input="filterInputField($event, 'email')" required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                Password <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.password">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="password" v-model="password" label="" type="password" @input="filterInputField($event, 'password')" required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                Confirm Password <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.confirmPassword">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="confirmPassword" v-model="confirmPassword" label="" @input="filterInputField($event, 'confirmPassword')" type="password" required variant="outlined"></v-text-field>
                        </div>
                    </v-form>
                    <v-alert class="success-alert" v-if="formStatus.register.showSuccess" density="compact" text="User Registered Successfully!" type="success"></v-alert>
                    <v-alert class="alert-error" v-if="formStatus.register.showError" density="compact" :text="formStatus.register.errorText" type="error"></v-alert>
                </v-card-text>
                <v-card-actions>
                    <v-btn @click="registerUser" class="ml-auto">REGISTER</v-btn>
                </v-card-actions>
            </v-tabs-window-item>

            <v-tabs-window-item :key="'reset'" :value="'reset'">
                <v-card-text>
                    <v-form ref="resetPasswordForm">
                        <div @keyup.enter="resetPassword">
                            <v-label class="mb-2">
                                Username <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.username">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="username" v-model="username" label="" @input="filterInputField($event, 'username')" clearable required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                Old Password <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.oldPassword">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="oldPassword" v-model="oldPassword" label="" type="password" @input="filterInputField($event, 'oldPassword')" clearable required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                New Password <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.newPassword">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="newPassword" v-model="newPassword" label="" type="password" @input="filterInputField($event, 'newPassword')" clearable required variant="outlined"></v-text-field>
                            <v-label class="mb-2">
                                Confirm New Password <span class="mx-1 text-red">*</span>
                                <v-tooltip :text="fieldTooltips.confirmPassword">
                                    <template v-slot:activator="{ props }">
                                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                    </template>
                                </v-tooltip>
                            </v-label>
                            <v-text-field name="confirmPassword" v-model="confirmPassword" label="" type="password" @input="filterInputField($event, 'confirmPassword')" clearable required variant="outlined"></v-text-field>
                        </div>
                    </v-form>
                    <v-alert class="success-alert" v-if="formStatus.reset.showSuccess" density="compact" text="Password Changed Successfully!" type="success"></v-alert>
                    <v-alert class="error-alert" v-if="formStatus.reset.showError" density="compact" :text="formStatus.reset.errorText" type="error"></v-alert>
                </v-card-text>
                <v-card-actions>
                    <v-btn @click="resetPassword" class="ml-auto">RESET PASSWORD</v-btn>
                </v-card-actions>
            </v-tabs-window-item>
        </v-tabs-window>
    </v-card>
</v-container>
</template>

<script>
import klcService from '@/klcService';
import { isValidString, isValidEmail, isValidPassword } from '@/js/dataValidationFunctions.js';
import { validateInputField } from '@/js/dataValidationFunctions.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { sessionService } from '@/sessionService';

export default {
    data() {
        return {
            tab: 'login',
            formStatus: {
                login: {
                    showError: false,
                    errorText: ''
                },
                register: {
                    showError: false,
                    showSuccess: false,
                    errorText: ''
                },
                reset: {
                    showError: false,
                    showSuccess: false,
                    errorText: ''
                },
            },
            usernameEmail: '',
            password: null,
            username: '',
            email: '',
            confirmPassword: null,
            oldPassword: null,
            newPassword: null,
        };
    },
    computed: {
        passwordsMatchRegister() {
            return this.password === this.confirmPassword;
        },
        passwordsMatchReset() {
            return this.newPassword === this.confirmPassword;
        },
        fieldTooltips() {
            const tooltips = {};
            const fieldList = Object.keys(inputFieldValidation);
            for (const field of fieldList) {
                tooltips[field] = inputFieldValidation[field].tooltip;
            }
            return tooltips;
        }
    },
    methods: {
        async userLogin() {

            const response = await klcService.login({
                userName: this.usernameEmail,
                password: this.password,
            });
            if (response && !response.error) {
                this.$store.dispatch('login', response.data);
                this.$router.push('/');
                this.formStatus.login.showError = false;
                sessionService.startSessionTimer();
            } else {
                this.setFormStatus('login', true, false, response.error);
            }
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        },
        async registerUser() {
            if (!isValidString(this.username)) {
                this.setFormStatus('register', true, false, `Please Enter Valid Username.`);
                return;
            }
            if (!isValidEmail(this.email)) {
                this.setFormStatus('register', true, false, 'Please Enter Valid Email.');
                return;
            }
            if (!isValidPassword(this.password)) {
                this.setFormStatus('register', true, false, 'Please Enter Valid Password.');
                return;
            }
            if (!this.passwordsMatchRegister) {
                this.setFormStatus('register', true, false, 'Passwords do not match.');
                return;
            }
            const response = await klcService.createUser(this.username, this.email, this.password);
            if (response && response.success) {
                this.setFormStatus('register', false, true, '');
            } else {
                this.setFormStatus('register', true, false, response.error);
            }
        },
        async resetPassword() {
            if (!this.passwordsMatchReset) {
                this.setFormStatus('reset', true, false, 'Passwords do not match.');
                return;
            }
            const response = await klcService.resetPassword(this.username, this.oldPassword, this.newPassword, this.confirmPassword);
            if (response && response.success) {
                this.setFormStatus('reset', false, true, '');
            } else {
                this.setFormStatus('reset', true, false, response.error);
            }
        },
        resetForm() {
            // Reset all form fields
            this.usernameEmail = '';
            this.password = null;
            this.username = '';
            this.email = '';
            this.confirmPassword = null;
            this.oldPassword = null;
            this.newPassword = null;

            // Reset form statuses
            Object.keys(this.formStatus).forEach(key => {
                this.formStatus[key].showError = false;
                this.formStatus[key].showSuccess = false;
                this.formStatus[key].errorText = '';
            });
        },
        setFormStatus(form, showError, showSuccess, errorText) {
            this.formStatus[form].showError = showError;
            this.formStatus[form].showSuccess = showSuccess;
            this.formStatus[form].errorText = errorText;
        }
    },
};
</script>

<style lang="scss" scoped>
.fill-height {
    height: 70vh !important;
}

.v-card {
    border: 1px solid #ccc;
}

.klc-logo {
    display: flex;
    align-items: center;

    img {
        height: 32px;
        margin-right: 8px;
    }
}
</style>
