import { Router, type IRouter } from "express";
import healthRouter from "./health";
import carRouter from "./car";

const router: IRouter = Router();

router.use(healthRouter);
router.use(carRouter);

export default router;
