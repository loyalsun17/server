const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getBrowseDevices,
  getBrowseListing,
  postBrowsePreview,
  postBrowseDownload,
  postBrowseStartAgent,
  postBrowseDisconnect,
  getBrowseDownloads,
  getBrowseDownloadFile,
} = require('../controllers/browseController');

const router = Router();

router.use(authenticate());
router.get('/devices', getBrowseDevices);
router.get('/downloads', getBrowseDownloads);
router.get('/downloads/:downloadId/file', getBrowseDownloadFile);
router.get('/devices/:targetId/list', getBrowseListing);
router.post('/devices/:targetId/preview', postBrowsePreview);
router.post('/devices/:targetId/download', postBrowseDownload);
router.post('/devices/:targetId/start-agent', postBrowseStartAgent);
router.post('/devices/:targetId/disconnect', postBrowseDisconnect);
module.exports = router;
