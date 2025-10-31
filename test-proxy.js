/**
 * SOCKS5 代理测试脚本
 * 用于测试 SOCKS5 代理是否可用，并获取代理 IP 信息
 */

const { SocksProxyAgent } = require('socks-proxy-agent');
const https = require('https');
const http = require('http');

// 代理配置
const PROXY_CONFIG = {
  // 原始代理字符串
  raw: 'edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10:061124:ep.ipflygates.com:6616',
  
  // 解析后的配置
  username: 'edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10',
  password: '061124',
  host: 'ep.ipflygates.com',
  port: 6616
};

/**
 * 构建 SOCKS5 代理 URL
 */
function buildProxyUrl(config) {
  return `socks5://${config.username}:${config.password}@${config.host}:${config.port}`;
}

/**
 * 测试代理连接
 */
async function testProxy() {
  console.log('='.repeat(60));
  console.log('🔍 开始测试 SOCKS5 代理');
  console.log('='.repeat(60));
  console.log('');
  
  console.log('📋 代理配置信息：');
  console.log(`   主机地址: ${PROXY_CONFIG.host}`);
  console.log(`   端口: ${PROXY_CONFIG.port}`);
  console.log(`   用户名: ${PROXY_CONFIG.username}`);
  console.log(`   密码: ${PROXY_CONFIG.password}`);
  console.log('');
  
  const proxyUrl = buildProxyUrl(PROXY_CONFIG);
  console.log(`🔗 代理 URL: ${proxyUrl}`);
  console.log('');
  
  try {
    // 创建代理 agent
    const agent = new SocksProxyAgent(proxyUrl);
    
    console.log('⏳ 正在连接代理服务器...');
    console.log('');
    
    // 测试 1: 获取 IP 信息（使用 ipify）
    console.log('📡 测试 1: 获取代理 IP 地址...');
    const ip = await getProxyIP(agent);
    console.log(`✅ 代理 IP: ${ip}`);
    console.log('');
    
    // 测试 2: 获取详细 IP 信息（使用 ip-api）
    console.log('📡 测试 2: 获取详细 IP 信息...');
    const ipInfo = await getIPInfo(agent);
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
    const speed = await testSpeed(agent);
    console.log(`✅ 响应时间: ${speed}ms`);
    console.log('');
    
    console.log('='.repeat(60));
    console.log('✅ 代理测试成功！');
    console.log('='.repeat(60));
    console.log('');
    
    // 输出配置建议
    printConfigGuide();
    
  } catch (error) {
    console.error('');
    console.error('='.repeat(60));
    console.error('❌ 代理测试失败！');
    console.error('='.repeat(60));
    console.error('');
    console.error('错误信息:', error.message);
    console.error('');
    console.error('可能的原因：');
    console.error('  1. 代理服务器地址或端口错误');
    console.error('  2. 用户名或密码错误');
    console.error('  3. 代理服务器不可用或已过期');
    console.error('  4. 网络连接问题');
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
      agent: agent
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      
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
      agent: agent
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
      agent: agent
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
 * 打印配置指南
 */
function printConfigGuide() {
  console.log('📝 配置指南：');
  console.log('');
  console.log('在应用程序中配置代理时，请按以下方式填写：');
  console.log('');
  console.log('┌─────────────────────────────────────────────────────────┐');
  console.log('│ 主机地址: ep.ipflygates.com                            │');
  console.log('│ 端口:     6616                                          │');
  console.log('│ 用户名:   edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10 │');
  console.log('│ 密码:     061124                                        │');
  console.log('└─────────────────────────────────────────────────────────┘');
  console.log('');
  console.log('💡 提示：');
  console.log('  - 确保所有字段都准确填写，包括用户名中的特殊字符');
  console.log('  - 用户名包含会话信息，可能会影响 IP 分配');
  console.log('  - 如果连接失败，请检查代理是否已过期或余额不足');
  console.log('');
}

// 运行测试
testProxy();

