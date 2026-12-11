const {
  listBotTokens,
  createBotToken,
  updateBotToken,
  deleteBotToken,
  findBotTokenById,
  getBotTokenCode,
} = require('../services/botTokenService');
const {
  getBotCodeTemplateRecord,
  updateBotCodeTemplate,
} = require('../services/botTemplateService');
const { getDefaultBotCodeTemplate } = require('../utils/botStarterCode');

async function getBotTokens(req, res, next) {
  try {
    const data = await listBotTokens();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBotToken(req, res, next) {
  try {
    const { botName } = req.body ?? {};
    if (!botName || !String(botName).trim()) {
      const err = new Error('botName is required');
      err.status = 400;
      throw err;
    }
    const data = await createBotToken({
      botName: String(botName).trim(),
      createdBy: req.user.id,
    });
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
}

async function patchBotToken(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { botName } = req.body ?? {};
    if (!botName || !String(botName).trim()) {
      const err = new Error('botName is required');
      err.status = 400;
      throw err;
    }
    const existing = await findBotTokenById(id);
    if (!existing) {
      const err = new Error('Bot token not found');
      err.status = 404;
      throw err;
    }
    const data = await updateBotToken(id, { botName: String(botName).trim() });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function removeBotToken(req, res, next) {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteBotToken(id);
    if (!deleted) {
      const err = new Error('Bot token not found');
      err.status = 404;
      throw err;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function downloadBotTokenCode(req, res, next) {
  try {
    const id = Number(req.params.id);
    const payload = await getBotTokenCode(id);
    if (!payload) {
      const err = new Error('Bot code not found');
      err.status = 404;
      throw err;
    }
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`
    );
    res.send(payload.botCode);
  } catch (err) {
    next(err);
  }
}

async function getBotCodeTemplateHandler(req, res, next) {
  try {
    const record = await getBotCodeTemplateRecord();
    res.json({
      data: {
        template: record?.template ?? getDefaultBotCodeTemplate(),
        updatedAt: record?.updatedAt ?? null,
        defaultTemplate: getDefaultBotCodeTemplate(),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function putBotCodeTemplateHandler(req, res, next) {
  try {
    const { template } = req.body ?? {};
    const record = await updateBotCodeTemplate(template);
    res.json({
      data: {
        template: record.template,
        updatedAt: record.updatedAt,
        defaultTemplate: getDefaultBotCodeTemplate(),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getBotTokens,
  postBotToken,
  patchBotToken,
  removeBotToken,
  downloadBotTokenCode,
  getBotCodeTemplateHandler,
  putBotCodeTemplateHandler,
};
