import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultPodcastService from "../services/podcastService.js"
import defaultCreditService from "../services/creditService.js"
import { generatePodcastSchema, interruptPodcastSchema } from "../validators/batch2.validator.js"

const assertObjectId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, "Invalid podcast ID")
    }
}

export const createPodcastsController = ({
    podcastSvc = defaultPodcastService,
    creditSvc = defaultCreditService,
} = {}) => {
    const listEpisodes = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const episodes = await podcastSvc.listEpisodes({ userId: req.user.id, course })
        return res.status(200).json(new ApiResponse(200, episodes, "Podcasts fetched"))
    })

    const getEpisode = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const ep = await podcastSvc.getEpisode({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, ep, "Podcast fetched"))
    })

    const generateEpisode = asyncHandler(async (req, res) => {
        const { data, error } = generatePodcastSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "podcast_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        try {
            const episode = await podcastSvc.generateEpisode({ userId: req.user.id, ...data })
            return res.status(201).json(new ApiResponse(201, episode, "Audio overview generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "podcast_error_refund" })
            }
            throw err
        }
    })

    const interruptHost = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = interruptPodcastSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "interrupt_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        try {
            const answer = await podcastSvc.interruptHost({
                id: req.params.id,
                userId: req.user.id,
                question: data.question,
            })
            return res.status(200).json(new ApiResponse(200, answer, "Host answered interrupt"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "interrupt_error_refund" })
            }
            throw err
        }
    })

    return { listEpisodes, getEpisode, generateEpisode, interruptHost }
}

const defaultCtrl = createPodcastsController()
export const { listEpisodes, getEpisode, generateEpisode, interruptHost } = defaultCtrl
