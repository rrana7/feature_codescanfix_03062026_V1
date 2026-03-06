<template>
    <NavBar />
    <LoginComponent />
</template>

<script>
import LoginComponent from '@/components/Users/LoginComponent';
import NavBar from '@/components/Navigation/NavBar';

export default {
    name: "login",
    components: {
        LoginComponent,
        NavBar
    }
};
</script>
