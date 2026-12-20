import { ObjectId } from "mongodb";
import { z } from "zod";
import { collections } from "../../config/db.js";
import { contactSchema } from "./contact.validation.js";

type ContactInput = z.infer<typeof contactSchema>;

export async function submitContact(input: ContactInput) {
  const doc = { _id: new ObjectId(), ...input, createdAt: new Date() };
  await collections.contactInquiries().insertOne(doc);
  console.log(`[contact] ${input.email} | ${input.subject}`);
  return { received: true };
}
