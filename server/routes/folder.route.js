import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    listFolders,
    createFolder,
    updateFolder,
    deleteFolder,
} from "../controllers/folder.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listFolders).post(verifyJWT, createFolder)
router.route("/:id").patch(verifyJWT, updateFolder).delete(verifyJWT, deleteFolder)

export default router
