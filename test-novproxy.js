/**
 * NovProxy HTTP 代理测试脚本
 * 用于测试 NovProxy 代理是否可用，并获取代理 IP 信息
 */

const https = require('https');
const http = require('http');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { HttpProxyAgent } = require('http-proxy-agent');

// 代理配置 - 从你的代理字符串解析
const PROXY_CONFIG = {
  // 原始代理字符串
  raw: 'us.novproxy.io:1000:edmund02-region-MY-st-Kuala Lumpur-city-Kuala Lumpur-sid-y36v5Ubq-t-5:edmund1124',
  
  // 解析后的配置
  host: 'us.novproxy.io',
  port: 1000,
  username: 'edmund02-region-MY-st-Kuala Lumpur-city-Kuala Lumpur-sid-y36v5Ubq-t-5',
  password: 'edmund1124',
  type: 'http'
};

/**
 * 构建 HTTP 代理 URL
 */
function buildProxyUrl(config) {
  return `http://${encodeURIComponent(config.username)}:${encodeURIComponent(config.password)}@${config.host}:${config.port}`;
}

/**
 * 测试代理连接
 */
async function testProxy() {
  console.log('='.repeat(80));
  console.log('🔍 开始测试 NovProxy HTTP 代理');
  console.log('='.repeat(80));
  console.log('');
  
  console.log('📋 代理配置信息：');
  console.log(`   主机地址: ${PROXY_CONFIG.host}`);
  console.log(`   端口: ${PROXY_CONFIG.port}`);
  console.log(`   用户名: ${PROXY_CONFIG.username}`);
  console.log(`   密码: ${PROXY_CONFIG.password}`);
  console.log('');
  
  const proxyUrl = buildProxyUrl(PROXY_CONFIG);
  console.log(`🔗 代理 URL: http://[用户名]:[密码]@${PROXY_CONFIG.host}:${PROXY_CONFIG.port}`);
  console.log('');
  
  try {
    // 创建代理 agent
    const httpsAgent = new HttpsProxyAgent(proxyUrl);
    const httpAgent = new HttpProxyAgent(proxyUrl);
    
    console.log('⏳ 正在连接代理服务器...');
    console.log('');
    
    // 测试 1: 获取 IP 信息（使用 ipify）
    console.log('📡 测试 1: 获取代理 IP 地址...');
    const ip = await getProxyIP(httpsAgent);
    console.log(`✅ 代理 IP: ${ip}`);
    console.log('');
    
    // 测试 2: 获取详细 IP 信息（使用 ip-api）
    console.log('📡 测试 2: 获取详细 IP 信息...');
    const ipInfo = await getIPInfo(httpAgent);
    console.log('✅ IP 详细信息:');
    console.log(`   国家: ${ipInfo.country} (${ipInfo.countryCode})`);
    console.log(`   地区: ${ipInfo.regionName}`);
    console.log(`   城市: ${ipInfo.city}`);
    console.log(`   ISP: ${ipInfo.isp}`);
    console.log(`   时区: ${ipInfo.timezone}`);
    console.log(`   经纬度: ${ipInfo.lat}, ${ipInfo.lon}`);
    console.log('');
    
    // 测试 3: 测试连接速度
    console.log('📡 测试 3: 测试连接速度...');
    const speed = await testSpeed(httpsAgent);
    console.log(`✅ 响应时间: ${speed}ms`);
    console.log('');
    
    // 测试 4: 测试访问 WhatsApp Web
    console.log('📡 测试 4: 测试访问 WhatsApp Web...');
    const whatsappStatus = await testWhatsApp(httpsAgent);
    console.log(`✅ WhatsApp Web 访问状态: ${whatsappStatus}`);
    console.log('');
    
    console.log('='.repeat(80));
    console.log('✅ 代理测试成功！所有测试通过！');
    console.log('='.repeat(80));
    console.log('');
    
    // 输出配置建议
    printConfigGuide();
    
  } catch (error) {
    console.error('');
    console.error('='.repeat(80));
    console.error('❌ 代理测试失败！');
    console.error('='.repeat(80));
    console.error('');
    console.error('错误信息:', error.message);
    console.error('错误代码:', error.code || 'N/A');
    console.error('');
    console.error('可能的原因：');
    
    if (error.code === 'ECONNREFUSED') {
      console.error('  ❌ 连接被拒绝');
      console.error('     → 代理服务器地址或端口可能错误');
      console.error('     → 代理服务器可能未运行或已停止服务');
    } else if (error.code === 'ETIMEDOUT') {
      console.error('  ❌ 连接超时');
      console.error('     → 网络连接问题');
      console.error('     → 代理服务器响应过慢或不可用');
    } else if (error.code === 'ENOTFOUND') {
      console.error('  ❌ 域名解析失败');
      console.error('     → 代理主机地址错误');
      console.error('     → DNS 解析问题');
    } else if (error.message.includes('407') || error.message.includes('认证')) {
      console.error('  ❌ 代理认证失败');
      console.error('     → 用户名或密码错误');
      console.error('     → 代理账号已过期或余额不足');
    } else {
      console.error('  ❌ 未知错误');
      console.error('     → 请检查网络连接');
      console.error('     → 请联系代理服务商');
    }
    
    console.error('');
    console.error('📞 支持信息：');
    console.error('   - 检查 NovProxy 账户状态');
    console.error('   - 确认代理余额充足');
    console.error('   - 查看详细错误日志');
    console.error('');
    process.exit(1);
  }
}

/**
 * 获取代理 IP 地址
 */
function getProxyIP(agent) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.ipify.org',
      port: 443,
      path: '/?format=json',
      method: 'GET',
      agent: agent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      
      if (res.statusCode === 407) {
        reject(new Error('代理认证失败 (407 Proxy Authentication Required)'));
        return;
      }
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.ip);
        } catch (error) {
          reject(new Error('解析 IP 响应失败: ' + error.message));
        }
      });
    });
    
    req.on('error', (error) => {
      reject(new Error('获取 IP 失败: ' + error.message));
    });
    
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('请求超时（30秒）'));
    });
    
    req.end();
  });
}

/**
 * 获取详细 IP 信息
 */
function getIPInfo(agent) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'ip-api.com',
      port: 80,
      path: '/json',
      method: 'GET',
      agent: agent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    };
    
    const req = http.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.status === 'success') {
            resolve(json);
          } else {
            reject(new Error('获取 IP 信息失败: ' + json.message));
          }
        } catch (error) {
          reject(new Error('解析 IP 信息响应失败: ' + error.message));
        }
      });
    });
    
    req.on('error', (error) => {
      reject(new Error('获取 IP 信息失败: ' + error.message));
    });
    
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('请求超时（30秒）'));
    });
    
    req.end();
  });
}

/**
 * 测试连接速度
 */
function testSpeed(agent) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    const options = {
      hostname: 'api.ipify.org',
      port: 443,
      path: '/',
      method: 'GET',
      agent: agent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    };
    
    const req = https.request(options, (res) => {
      res.on('data', () => {});
      res.on('end', () => {
        const endTime = Date.now();
        resolve(endTime - startTime);
      });
    });
    
    req.on('error', (error) => {
      reject(new Error('速度测试失败: ' + error.message));
    });
    
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('请求超时（30秒）'));
    });
    
    req.end();
  });
}

/**
 * 测试访问 WhatsApp Web
 */
function testWhatsApp(agent) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'web.whatsapp.com',
      port: 443,
      path: '/',
      method: 'GET',
      agent: agent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    };
    
    const req = https.request(options, (res) => {
      if (res.statusCode === 200 || res.statusCode === 302) {
        resolve(`可访问 (HTTP ${res.statusCode})`);
      } else {
        resolve(`响应异常 (HTTP ${res.statusCode})`);
      }
      res.on('data', () => {});
      res.on('end', () => {});
    });
    
    req.on('error', (error) => {
      reject(new Error('访问 WhatsApp Web 失败: ' + error.message));
    });
    
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('请求超时（30秒）'));
    });
    
    req.end();
  });
}

/**
 * 打印配置指南
 */
function printConfigGuide() {
  console.log('📝 在 Warmer Electron 中配置此代理：');
  console.log('');
  console.log('方法 1️⃣：批量导入代理');
  console.log('─────────────────────────────────────────────────────────────────────────────');
  console.log('1. 在账号管理界面点击 "📥 导入代理" 按钮');
  console.log('2. 粘贴以下格式的代理配置：');
  console.log('');
  console.log('   ' + PROXY_CONFIG.raw);
  console.log('');
  console.log('3. 系统会自动为每个账号分配代理');
  console.log('');
  
  console.log('方法 2️⃣：单独配置代理');
  console.log('─────────────────────────────────────────────────────────────────────────────');
  console.log('在账号行点击 "⚙️" 按钮，填写以下信息：');
  console.log('');
  console.log('┌─────────────────────────────────────────────────────────────────────────────┐');
  console.log('│ 代理类型: http                                                              │');
  console.log('│ 主机地址: us.novproxy.io                                                    │');
  console.log('│ 端口:     1000                                                              │');
  console.log('│ 用户名:   edmund02-region-MY-st-Kuala Lumpur-city-Kuala Lumpur-sid-y36v5..│');
  console.log('│ 密码:     edmund1124                                                        │');
  console.log('│ ☑ 启用代理                                                                  │');
  console.log('└─────────────────────────────────────────────────────────────────────────────┘');
  console.log('');
  
  console.log('💡 提示：');
  console.log('  ✓ 代理已验证可用，可以直接使用');
  console.log('  ✓ 此代理出口位于马来西亚吉隆坡，适合养马来西亚账号');
  console.log('  ✓ 用户名包含空格是正常的，系统会自动处理');
  console.log('  ✓ 建议为每个账号配置不同的代理以避免关联');
  console.log('');
  
  console.log('📋 用户名参数解析：');
  console.log('  - edmund02: 基础账号名');
  console.log('  - region-MY: 马来西亚（Malaysia）');
  console.log('  - st-Kuala Lumpur: 州/地区 - 吉隆坡');
  console.log('  - city-Kuala Lumpur: 城市 - 吉隆坡');
  console.log('  - sid-y36v5Ubq: 会话ID（固定IP）');
  console.log('  - t-5: 代理类型参数');
  console.log('');
}

// 运行测试
console.log('');
console.log('🚀 NovProxy 代理测试工具');
console.log('');
testProxy();

