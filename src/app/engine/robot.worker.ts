import { RobotRequest, planShot } from './robot';

addEventListener('message', ({ data }: MessageEvent<{ id: number; request: RobotRequest }>) => {
  postMessage({ id: data.id, plan: planShot(data.request) });
});
