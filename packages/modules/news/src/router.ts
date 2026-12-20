import {
  createAnnouncement,
  deleteAnnouncement,
  deleteAnnouncementImage,
  getAnnouncement,
  listAnnouncements,
  updateAnnouncement,
  uploadAnnouncementImage,
} from './handlers/announcements';
import {
  createBlog,
  deleteBlog,
  getBlogById,
  getBlogBySlug,
  listDrafts,
  listPublishedBlogs,
  publishBlog,
  unpublishBlog,
  updateBlog,
} from './handlers/blogs';
import { listNews, newsImage } from './handlers/kiosk-feed';
import {
  createSystemMessage,
  deleteSystemMessage,
  getSystemMessage,
  listSystemMessages,
  updateSystemMessage,
} from './handlers/system-messages';

export const newsRouter = {
  announcements: {
    create: createAnnouncement,
    delete: deleteAnnouncement,
    deleteImage: deleteAnnouncementImage,
    get: getAnnouncement,
    list: listAnnouncements,
    update: updateAnnouncement,
    uploadImage: uploadAnnouncementImage,
  },
  blogs: {
    create: createBlog,
    delete: deleteBlog,
    drafts: listDrafts,
    get: getBlogBySlug,
    getById: getBlogById,
    list: listPublishedBlogs,
    publish: publishBlog,
    unpublish: unpublishBlog,
    update: updateBlog,
  },
  kioskFeed: {
    image: newsImage,
    list: listNews,
  },
  systemMessages: {
    create: createSystemMessage,
    delete: deleteSystemMessage,
    get: getSystemMessage,
    list: listSystemMessages,
    update: updateSystemMessage,
  },
};
