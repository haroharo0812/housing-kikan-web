/**
 * API の入り口。
 *
 * /api/auth 以外はログインを必須にする。
 * 機能ごとの参照・編集の可否は、各ルートで requireView / requireEdit が見る。
 */

import { Router } from 'express';
import { requireLogin } from '../lib/http.js';
import { router as authRouter } from './auth.js';
import { router as masterRouter } from './master.js';
import { router as housingRouter } from './housing.js';
import { router as developmentRouter } from './development.js';
import { router as rentalRouter } from './rental.js';
import { router as careRouter } from './care.js';
import { router as afterRouter } from './after.js';
import { router as accountingRouter } from './accounting.js';
import { router as approvalRouter } from './approval.js';
import { router as dashboardRouter } from './dashboard.js';

export const api = Router();

api.use('/auth', authRouter);

api.use(requireLogin);

api.use('/master', masterRouter);
api.use('/dashboard', dashboardRouter);
api.use('/approval', approvalRouter);
api.use('/housing', housingRouter);
api.use('/development', developmentRouter);
api.use('/rental', rentalRouter);
api.use('/care', careRouter);
api.use('/after', afterRouter);
api.use('/accounting', accountingRouter);
