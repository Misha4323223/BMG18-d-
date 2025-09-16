/**
 * VKService - Централизованный сервис для работы с VK API
 * Предотвращает внутренние HTTP-вызовы и обеспечивает прямые вызовы к VK API
 */
import crypto from 'crypto';

interface VKGroup {
  id: number;
  name: string;
  screen_name: string;
  description?: string;
  members_count?: number;
  activity?: string;
  type?: string;
  photo_200?: string;
  is_closed?: number;
  verified?: number;
}

interface VKGroupsSearchResponse {
  response: {
    count: number;
    items: VKGroup[];
  };
  error?: {
    error_code: number;
    error_msg: string;
  };
}

interface VKResolveResponse {
  response: {
    object_id: number;
    type: string;
  };
  error?: {
    error_code: number;
    error_msg: string;
  };
}

interface VKPost {
  id: number;
  text: string;
  date: number;
  attachments?: any[];
}

interface VKWallResponse {
  response: {
    count: number;
    items: VKPost[];
  };
  error?: {
    error_code: number;
    error_msg: string;
  };
}

interface VKGroupInfo {
  id: number;
  name: string;
  screen_name: string;
  description?: string;
  members_count?: number;
  activity?: string;
  type?: string;
  photo_200?: string;
  is_closed?: number;
  verified?: number;
  status?: string;
  site?: string;
  contacts?: any[];
}

interface VKGroupInfoResponse {
  response: {
    groups: VKGroupInfo[];
    profiles: any[];
  };
  error?: {
    error_code: number;
    error_msg: string;
  };
}

interface VKProduct {
  id: number;
  title: string;
  description?: string;
  price: {
    amount: number;
    currency: {
      id: number;
      name: string;
    };
    text: string;
  };
  availability: number;
  date: number;
  thumb_photo?: string;
  photos?: any[];
}

interface VKMarketResponse {
  response: {
    count: number;
    items: VKProduct[];
  };
  error?: {
    error_code: number;
    error_msg: string;
  };
}

export class VKService {
  private accessToken: string;
  private apiVersion: string = '5.199';

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  /**
   * Поиск групп VK по названию
   */
  async searchGroups(query: string, count: number = 10): Promise<VKGroup[]> {
    try {
      console.log(`🔍 VKService: Searching groups for "${query}"`);
      
      const searchUrl = 'https://api.vk.com/method/groups.search';
      const params = new URLSearchParams({
        q: query,
        count: count.toString(),
        fields: 'name,screen_name,description,members_count,activity,type,photo_200,is_closed,verified',
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${searchUrl}?${params}`);
      
      // Проверяем HTTP статус ответа
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }
      
      const data: VKGroupsSearchResponse = await response.json();

      if (data.error) {
        throw new Error(`VK API Error: ${data.error.error_code} - ${data.error.error_msg}`);
      }

      if (!data.response || !data.response.items) {
        return [];
      }

      console.log(`✅ VKService: Found ${data.response.items.length} groups`);
      return data.response.items;
      
    } catch (error) {
      console.error('❌ VKService: Error searching groups:', error);
      throw error;
    }
  }

  /**
   * Поиск лучшего совпадения группы по названию компании
   */
  async findBestGroupMatch(companyName: string): Promise<{ group: VKGroup; link: string } | null> {
    try {
      const groups = await this.searchGroups(companyName, 5);
      
      if (groups.length === 0) {
        return null;
      }

      // Берем первое совпадение как лучшее
      const bestMatch = groups[0];
      const link = `https://vk.com/${bestMatch.screen_name}`;
      
      console.log(`✅ VKService: Best match for "${companyName}": ${link}`);
      return { group: bestMatch, link };
      
    } catch (error) {
      console.error(`❌ VKService: Error finding best match for "${companyName}":`, error);
      return null;
    }
  }

  /**
   * Резолв screen name (username) в ID и тип объекта
   */
  async resolveScreenName(screenName: string): Promise<{ id: number; type: string } | null> {
    try {
      console.log(`🔍 VKService: Resolving screen name "${screenName}"`);
      
      const resolveUrl = 'https://api.vk.com/method/utils.resolveScreenName';
      const params = new URLSearchParams({
        screen_name: screenName,
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${resolveUrl}?${params}`);
      
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }
      
      const data: VKResolveResponse = await response.json();

      if (data.error) {
        throw new Error(`VK API Error: ${data.error.error_code} - ${data.error.error_msg}`);
      }

      if (!data.response) {
        return null;
      }

      console.log(`✅ VKService: Resolved "${screenName}" as ${data.response.type} with ID ${data.response.object_id}`);
      return {
        id: data.response.object_id,
        type: data.response.type
      };
      
    } catch (error) {
      console.error(`❌ VKService: Error resolving screen name "${screenName}":`, error);
      return null;
    }
  }

  /**
   * Валидация access token (более мягкая проверка)
   */
  async validateToken(): Promise<boolean> {
    try {
      // Используем более универсальный метод, который работает с любыми токенами
      const testUrl = 'https://api.vk.com/method/groups.getById';
      const params = new URLSearchParams({
        group_id: '1', // Тестируем на существующей группе ВКонтакте (id=1)
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${testUrl}?${params}`);
      
      if (!response.ok) {
        console.log(`❌ VKService: HTTP error during token validation: ${response.status}`);
        return false;
      }
      
      const data = await response.json();

      // Не блокируем токен на большинстве ошибок - многие токены имеют ограниченные права
      if (data.error) {
        const errorCode = data.error.error_code;
        // Только критические ошибки токена считаем невалидными
        if (errorCode === 5 || errorCode === 100 || errorCode === 113) { // Неправильный токен, неверные параметры, неверный userId
          console.log(`❌ VKService: Invalid token (error ${errorCode}): ${data.error.error_msg}`);
          return false;
        } else {
          // Другие ошибки (например, недостаточно прав) не означают невалидный токен
          console.log(`⚠️ VKService: Token has limited permissions (error ${errorCode}), but appears valid: ${data.error.error_msg}`);
          return true;
        }
      }

      console.log('✅ VKService: Token is valid and has appropriate permissions');
      return true;
      
    } catch (error) {
      console.error('❌ VKService: Error validating token:', error);
      return false;
    }
  }

  /**
   * Получение детальной информации о группе
   */
  async getGroupInfo(groupId: string): Promise<VKGroupInfo | null> {
    try {
      console.log(`🔍 VKService: Getting group info for "${groupId}"`);
      
      const infoUrl = 'https://api.vk.com/method/groups.getById';
      const params = new URLSearchParams({
        group_id: groupId,
        fields: 'name,screen_name,description,members_count,activity,type,photo_200,is_closed,verified,status,site,contacts',
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${infoUrl}?${params}`);
      
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }
      
      const data: VKGroupInfoResponse = await response.json();

      // Debug logging
      console.log(`🔍 VKService: Raw API response:`, JSON.stringify(data, null, 2));

      if (data.error) {
        throw new Error(`VK API Error: ${data.error.error_code} - ${data.error.error_msg}`);
      }

      if (!data.response || !data.response.groups || data.response.groups.length === 0) {
        console.log('❌ VKService: No group data in response');
        return null;
      }

      const groupInfo = data.response.groups[0];
      if (!groupInfo) {
        console.log('❌ VKService: Group info is undefined');
        return null;
      }

      console.log(`✅ VKService: Got group info for "${groupInfo.name || 'Unknown'}"`);
      return groupInfo;
      
    } catch (error) {
      console.error(`❌ VKService: Error getting group info for "${groupId}":`, error);
      return null;
    }
  }

  /**
   * Получение постов с стены группы
   */
  async getGroupPosts(groupId: string, count: number = 20): Promise<VKPost[]> {
    try {
      console.log(`🔍 VKService: Getting ${count} posts from group "${groupId}"`);
      
      const wallUrl = 'https://api.vk.com/method/wall.get';
      const params = new URLSearchParams({
        owner_id: `-${groupId}`, // Отрицательный ID для групп
        count: count.toString(),
        filter: 'owner', // Только посты от владельца группы
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${wallUrl}?${params}`);
      
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }
      
      const data: VKWallResponse = await response.json();

      if (data.error) {
        throw new Error(`VK API Error: ${data.error.error_code} - ${data.error.error_msg}`);
      }

      if (!data.response || !data.response.items) {
        return [];
      }

      console.log(`✅ VKService: Got ${data.response.items.length} posts from group`);
      return data.response.items;
      
    } catch (error) {
      console.error(`❌ VKService: Error getting posts from group "${groupId}":`, error);
      return [];
    }
  }

  /**
   * Получение товаров из магазина VK группы
   */
  async getGroupProducts(groupId: string, count: number = 20): Promise<VKProduct[]> {
    try {
      console.log(`🛍️ VKService: Getting ${count} products from group "${groupId}"`);
      
      const marketUrl = 'https://api.vk.com/method/market.get';
      const params = new URLSearchParams({
        owner_id: `-${groupId}`, // Отрицательный ID для групп
        count: count.toString(),
        extended: '1', // Получаем расширенную информацию
        access_token: this.accessToken,
        v: this.apiVersion
      });

      const response = await fetch(`${marketUrl}?${params}`);
      
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }
      
      const data: VKMarketResponse = await response.json();

      if (data.error) {
        // Ошибка 921 означает, что у группы нет магазина - это не критично
        if (data.error.error_code === 921) {
          console.log(`ℹ️ VKService: Group "${groupId}" has no market/products`);
          return [];
        }
        throw new Error(`VK API Error: ${data.error.error_code} - ${data.error.error_msg}`);
      }

      if (!data.response || !data.response.items) {
        return [];
      }

      console.log(`✅ VKService: Got ${data.response.items.length} products from group`);
      return data.response.items;
      
    } catch (error) {
      console.error(`❌ VKService: Error getting products from group "${groupId}":`, error);
      return [];
    }
  }

  /**
   * Получение полной информации о бренде из VK группы
   */
  async getBrandInfoFromGroup(groupId: string): Promise<{ info: VKGroupInfo; posts: VKPost[]; products: VKProduct[] } | null> {
    try {
      console.log(`🏢 VKService: Getting brand info from VK group "${groupId}"`);
      
      const [groupInfo, posts, products] = await Promise.all([
        this.getGroupInfo(groupId),
        this.getGroupPosts(groupId, 10), // Берем 10 последних постов для анализа бренда
        this.getGroupProducts(groupId, 20) // Берем до 20 товаров из магазина
      ]);

      if (!groupInfo) {
        console.log(`❌ VKService: Could not get group info for "${groupId}"`);
        return null;
      }

      console.log(`✅ VKService: Successfully got brand info for "${groupInfo.name}" (${posts.length} posts, ${products.length} products)`);
      return { info: groupInfo, posts, products };
      
    } catch (error) {
      console.error(`❌ VKService: Error getting brand info from group "${groupId}":`, error);
      return null;
    }
  }

  /**
   * Создание экземпляра VKService с проверкой токена
   */
  static async create(accessToken: string): Promise<VKService | null> {
    try {
      const service = new VKService(accessToken);
      const isValid = await service.validateToken();
      
      if (!isValid) {
        console.error('❌ VKService: Cannot create service with invalid token');
        return null;
      }
      
      console.log('✅ VKService: Service created successfully');
      return service;
      
    } catch (error) {
      console.error('❌ VKService: Error creating service:', error);
      return null;
    }
  }
}

/**
 * Безопасные функции шифрования/расшифровки токенов с AES-256-GCM
 */
const ALGORITHM = 'aes-256-gcm';
const ENCRYPTION_KEY = process.env.VK_ENCRYPTION_KEY || 'default-secret-key-for-vk-tokens-32-chars';

// Создаем ключ нужной длины (32 байта для AES-256)
const keyBuffer = Buffer.from(ENCRYPTION_KEY).subarray(0, 32);
if (keyBuffer.length < 32) {
  keyBuffer.fill(0, keyBuffer.length, 32); // Дополняем нулями если ключ короткий
}

/**
 * Шифрование access token с AES-256-GCM
 */
export function encryptAccessToken(text: string): string {
  try {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Формат: iv:authTag:encryptedData
    return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
  } catch (error) {
    console.error('❌ Error encrypting VK token:', error);
    throw new Error('Failed to encrypt VK access token');
  }
}

/**
 * Расшифровка access token с поддержкой старого и нового формата
 */
export function decryptAccessToken(encryptedToken: string): string {
  try {
    // Проверяем формат - новый содержит два двоеточия (iv:authTag:data)
    const parts = encryptedToken.split(':');
    
    if (parts.length === 3) {
      // Новый безопасный формат AES-256-GCM
      const [ivHex, authTagHex, encryptedData] = parts;
      
      const iv = Buffer.from(ivHex, 'hex');
      const authTag = Buffer.from(authTagHex, 'hex');
      const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
      
      decipher.setAuthTag(authTag);
      
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } else if (parts.length === 2) {
      // Старый формат AES-256-CBC (для обратной совместимости)
      const [ivHex, encryptedData] = parts;
      const iv = Buffer.from(ivHex, 'hex');
      
      // Пробуем разные варианты ключей для обратной совместимости
      const keysToTry = [
        keyBuffer, // Текущий ключ
        // Старый ключ без обрезки до 32 байт
        (() => {
          const oldKey = process.env.VK_ENCRYPTION_KEY || 'default-secret-key-for-vk-tokens';
          const oldKeyBuffer = Buffer.from(oldKey);
          if (oldKeyBuffer.length < 32) {
            oldKeyBuffer.fill(0, oldKeyBuffer.length, 32);
          }
          return oldKeyBuffer.subarray(0, 32);
        })(),
        // Ключ как в deprecated методе
        (() => {
          const deprecatedKey = process.env.VK_ENCRYPTION_KEY || 'default-secret-key-for-vk-tokens';
          return Buffer.from(deprecatedKey).subarray(0, 32);
        })()
      ];
      
      for (let i = 0; i < keysToTry.length; i++) {
        try {
          const decipher = crypto.createDecipheriv('aes-256-cbc', keysToTry[i], iv);
          
          let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          
          console.log(`✅ Successfully decrypted VK token using key variant ${i + 1}`);
          return decrypted;
        } catch (keyError) {
          console.log(`❌ Failed to decrypt with key variant ${i + 1}:`, keyError instanceof Error ? keyError.message : String(keyError));
        }
      }
      
      // Последняя попытка: возможно токен был зашифрован deprecated методом без IV
      try {
        console.log('⚠️ Trying deprecated createDecipher method for 2-part token');
        const secretKey = process.env.VK_ENCRYPTION_KEY || 'default-secret-key-for-vk-tokens';
        const decipher = crypto.createDecipher('aes-256-cbc', secretKey);
        
        let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        
        console.log('✅ Successfully decrypted VK token using deprecated method');
        return decrypted;
      } catch (deprecatedError) {
        console.log('❌ Failed with deprecated method:', deprecatedError instanceof Error ? deprecatedError.message : String(deprecatedError));
      }
      
      throw new Error('Failed to decrypt with any key variant');
    } else {
      // Очень старый формат с deprecated createDecipher (поэтапная миграция)
      console.warn('⚠️ Using deprecated decryption for old token format');
      const secretKey = process.env.VK_ENCRYPTION_KEY || 'default-secret-key-for-vk-tokens';
      const decipher = crypto.createDecipher('aes-256-cbc', secretKey);
      
      let decrypted = decipher.update(encryptedToken, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    }
  } catch (error) {
    console.error('❌ Error decrypting VK token:', error);
    throw new Error('Failed to decrypt VK access token');
  }
}