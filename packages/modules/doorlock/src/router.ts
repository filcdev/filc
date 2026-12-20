import {
  createCard,
  deleteCard,
  listCards,
  listDoorlockUsers,
  updateCard,
} from './handlers/cards';
import {
  createDevice,
  deleteDevice,
  listDevices,
  updateDevice,
} from './handlers/devices';
import { exportLogs } from './handlers/export';
import { listLogs } from './handlers/logs';
import { triggerBulkOta, triggerDeviceOta } from './handlers/ota';
import {
  activateVirtualCard,
  listSelfCards,
  updateSelfCardFrozen,
} from './handlers/self';
import { deviceStats, doorlockStats } from './handlers/stats';

export const doorlockRouter = {
  cards: {
    create: createCard,
    delete: deleteCard,
    list: listCards,
    update: updateCard,
    users: listDoorlockUsers,
  },
  devices: {
    create: createDevice,
    delete: deleteDevice,
    list: listDevices,
    stats: deviceStats,
    triggerOta: triggerDeviceOta,
    update: updateDevice,
    updateAll: triggerBulkOta,
  },
  logs: {
    export: exportLogs,
    list: listLogs,
  },
  self: {
    cards: {
      activate: activateVirtualCard,
      list: listSelfCards,
      setFrozen: updateSelfCardFrozen,
    },
  },
  stats: {
    overview: doorlockStats,
  },
};
