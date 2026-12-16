import { Role } from "../constants/app.constants";
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; sessionId: string; familyId: string };
      requestId?: string;
    }
  }
}
export {};
