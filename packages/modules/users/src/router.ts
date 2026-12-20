import { deleteAvatar, getAvatar, uploadAvatar } from './avatar';
import { getUsersSettings, updateUsersSettings } from './settings';
import { listUsers, updateUser } from './users';

export const usersRouter = {
  avatar: {
    delete: deleteAvatar,
    get: getAvatar,
    upload: uploadAvatar,
  },
  list: listUsers,
  settings: getUsersSettings,
  update: updateUser,
  updateSettings: updateUsersSettings,
};
