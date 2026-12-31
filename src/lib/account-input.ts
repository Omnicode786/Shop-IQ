import {z} from "zod";
/** bcrypt truncates after 72 bytes; reject rather than silently accepting a shorter secret. */
export const newPassword=z.string().min(8,"Use at least 8 characters.").max(72).refine(p=>Buffer.byteLength(p,"utf8")<=72,"Use a password of at most 72 UTF-8 bytes.");
export const signupInput=z.object({shopName:z.string().trim().min(1).max(100),name:z.string().trim().min(1).max(100),email:z.string().trim().email().max(254).toLowerCase(),password:newPassword}).strict();
