import Groq from "groq-sdk"

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY || (process.env.NODE_ENV === "test" ? "test-groq-key" : undefined),
    timeout: 30_000,
    maxRetries:2
})

export default groq