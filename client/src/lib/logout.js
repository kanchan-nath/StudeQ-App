import { apiFetch, clearAccessToken } from "./api.js";
import { disConnectSocket } from "./socket.js";
import { resetAnalyticsUser } from "./analytics.js";

const logout = async (setUser, navigate) => {
    disConnectSocket();
    try {
        await apiFetch("/api/auth/logout", { method: "POST" });
    } catch (err){
        console.warn("Logout API failed:", err.message);
    }
    resetAnalyticsUser();
    clearAccessToken();
    setUser(null);
    navigate("/login");
};
export default logout;