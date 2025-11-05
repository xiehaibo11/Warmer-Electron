/**
 * Logger 系统
 * 彩色控制台日志输出
 */

const APP_NAME = 'WhatsApp Warmer';
const APP_VERSION = '1.0.0';

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
  blue: '\x1b[34m',
  gray: '\x1b[90m'
};

const logger = {
  banner() {
    console.log('\n' + colors.bright + colors.cyan + '============================================================' + colors.reset);
    console.log(colors.bright + colors.cyan + '        >> WASetup Setup WARMER - ELECTRON APP <<        ' + colors.reset);
    console.log(colors.bright + colors.cyan + '============================================================' + colors.reset);
    console.log(colors.gray + '  Version: ' + colors.bright + APP_VERSION + colors.reset + colors.gray + ' | Platform: ' + colors.bright + process.platform + colors.reset + colors.gray + ' | Node: ' + colors.bright + process.versions.node + colors.reset);
    console.log(colors.gray + '  Electron: ' + colors.bright + process.versions.electron + colors.reset + colors.gray + ' | Chrome: ' + colors.bright + process.versions.chrome + colors.reset);
    console.log('');
  },

  success(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.green + ' [OK] ' + colors.reset + message);
  },

  info(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.cyan + ' [INFO] ' + colors.reset + message);
  },

  warn(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.yellow + ' [WARN] ' + colors.reset + message);
  },

  error(message, error = null) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.red + ' [ERROR] ' + colors.reset + message);
    if (error) {
      console.log(colors.red + '   >> ' + error.message + colors.reset);
    }
  },

  ready(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.bright + colors.green + ' [READY] ' + colors.reset + colors.bright + message + colors.reset);
  },

  separator() {
    console.log(colors.gray + '  ------------------------------------------------------------' + colors.reset);
  }
};

module.exports = logger;

