import { departures } from './handlers/departures';
import { heartbeat } from './handlers/heartbeat';
import {
  createKiosk,
  deleteKiosk,
  listKiosks,
  updateKiosk,
} from './handlers/kiosks';
import { weather } from './handlers/weather';

export const kioskRouter = {
  create: createKiosk,
  delete: deleteKiosk,
  departures,
  heartbeat,
  list: listKiosks,
  update: updateKiosk,
  weather,
};
