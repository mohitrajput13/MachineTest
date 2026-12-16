import { z } from "zod";
export const registerSchema = z.object({ body: z.object({
  name: z.string().min(2).max(100), email: z.string().email(),
  password: z.string().min(12).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/),
  role: z.enum(["customer", "vendor"]).default("customer")
}) });
export const loginSchema = z.object({ body: z.object({ email: z.string().email(), password: z.string().min(1) }) });
