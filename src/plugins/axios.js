import axios from 'axios';
import store from '@/store';

const axiosInstance = axios.create({
    withCredentials: true, // Enable sending cookies with requests
});

axiosInstance.interceptors.request.use(
    (config) => {
        // Get the CSRF token, roleId, and userId from the store
        const csrfToken = store.state.csrfToken;
        const roleId = store.state.auth.role;
        const userId = store.state.auth._id;

        // Set the headers for authentication and tracking
        config.headers['csrf-token'] = csrfToken;
        config.headers['role'] = roleId;
        config.headers['user-id'] = userId;
        
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

export default axiosInstance;