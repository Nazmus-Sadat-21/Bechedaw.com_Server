import { Router } from "express";
import { verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { listHandler, markAllReadHandler, markReadHandler } from "./notification.controller.js";
import { idParamSchema, listQuerySchema } from "./notification.validation.js";

export const notificationRoutes = Router();
notificationRoutes.use(verifyJWT);
notificationRoutes.get("/", validate({ query: listQuerySchema }), asyncHandler(listHandler));
notificationRoutes.patch("/read-all", asyncHandler(markAllReadHandler));
notificationRoutes.patch("/:id/read", validate({ params: idParamSchema }), asyncHandler(markReadHandler));
