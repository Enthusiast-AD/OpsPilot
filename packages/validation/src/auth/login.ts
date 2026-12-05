import {z} from "zod";

export const loginSchema = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email({error:"Invalid email address"})),
    password: z.string().min(1, {error:"Password is required"})
})

export type LoginInput = z.infer<typeof loginSchema>