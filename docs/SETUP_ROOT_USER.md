# Configuração de Usuário ROOT

Este documento explica como configurar o primeiro usuário ROOT (super admin) na plataforma Ciberforge.

## O que é o usuário ROOT?

O usuário ROOT é o super administrador da plataforma com **permissões totais**:
- ✅ Acesso completo a todos os módulos (CRM, Tasks, Workflows, Settings)
- ✅ Pode criar, editar e deletar qualquer recurso
- ✅ Acesso a configurações de branding e domínios
- ✅ Pode gerenciar outros usuários e suas permissões
- ✅ Badge roxo distintivo no sidebar

## Hierarquia de Roles

1. **ROOT** - Super admin com acesso total (roxo)
2. **ADMIN** - Admin com acesso total exceto algumas configurações de sistema (vermelho)
3. **MANAGER** - Gerente com acesso a CRM e workflows (azul)
4. **MEMBER** - Membro com acesso limitado (verde)
5. **VIEWER** - Apenas visualização (cinza)

## Como configurar o usuário ROOT

### Opção 1: Via Clerk Dashboard (Recomendado)

1. **Acesse o Clerk Dashboard**
   - Vá para https://dashboard.clerk.com
   - Selecione seu projeto Ciberforge

2. **Encontre seu usuário**
   - Vá em "Users" no menu lateral
   - Encontre o usuário que será ROOT

3. **Adicione o metadata**
   - Clique no usuário
   - Vá na aba "Metadata"
   - Em "Public metadata", adicione:
   ```json
   {
     "role": "ROOT"
   }
   ```
   - Clique em "Save"

4. **Faça logout e login novamente**
   - Saia da aplicação
   - Faça login novamente
   - Você verá o badge "ROOT" roxo no sidebar

### Opção 2: Via API do Clerk

Se você preferir automatizar via código:

```typescript
import { clerkClient } from '@clerk/nextjs/server';

async function setUserAsRoot(userId: string) {
  await clerkClient.users.updateUserMetadata(userId, {
    publicMetadata: {
      role: 'ROOT'
    }
  });
}

// Uso:
await setUserAsRoot('user_xxxxxxxxxxxxx');
```

### Opção 3: Durante o signup (Primeiro usuário)

Você pode modificar o fluxo de signup para tornar o primeiro usuário automaticamente ROOT:

```typescript
// apps/web/app/api/webhooks/clerk/route.ts
import { Webhook } from 'svix';
import { headers } from 'next/headers';
import { clerkClient } from '@clerk/nextjs/server';

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
  
  const headerPayload = headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");
  
  const body = await req.text();
  
  const wh = new Webhook(WEBHOOK_SECRET);
  const evt = wh.verify(body, {
    "svix-id": svix_id!,
    "svix-timestamp": svix_timestamp!,
    "svix-signature": svix_signature!,
  });
  
  if (evt.type === 'user.created') {
    // Verificar se é o primeiro usuário
    const users = await clerkClient.users.getUserList();
    
    if (users.length === 1) {
      // Primeiro usuário vira ROOT automaticamente
      await clerkClient.users.updateUserMetadata(evt.data.id, {
        publicMetadata: {
          role: 'ROOT'
        }
      });
    } else {
      // Usuários subsequentes começam como VIEWER
      await clerkClient.users.updateUserMetadata(evt.data.id, {
        publicMetadata: {
          role: 'VIEWER'
        }
      });
    }
  }
  
  return new Response('', { status: 200 });
}
```

## Verificação

Após configurar o usuário ROOT, você pode verificar:

1. **No Frontend:**
   - Badge roxo "ROOT" aparece no sidebar
   - Todos os menus estão visíveis (incluindo Settings)
   - Todos os botões de ação estão habilitados (Add Lead, Add Company, etc.)

2. **No Console do Browser:**
   ```javascript
   // Abra o DevTools (F12)
   // Na aba Console, digite:
   localStorage.getItem('clerk-db-jwt')
   // Decodifique o JWT em jwt.io para ver o metadata
   ```

3. **Via Hook:**
   ```typescript
   import { usePermissions } from '@/hooks/use-permissions';
   
   function MyComponent() {
     const { userRole, isRoot } = usePermissions();
     
     console.log('Role:', userRole); // "ROOT"
     console.log('Is Root?', isRoot); // true
   }
   ```

## Gerenciando outros usuários

Como ROOT, você pode definir roles para outros usuários:

1. **Via Clerk Dashboard:**
   - Vá em Users
   - Selecione o usuário
   - Edite o Public Metadata
   - Defina `"role": "ADMIN"` (ou MANAGER, MEMBER, VIEWER)

2. **Via UI (Futuro):**
   - Em breve teremos uma página `/settings/users`
   - Onde você poderá gerenciar roles diretamente pela interface

## Segurança

⚠️ **IMPORTANTE:**
- Mantenha o número de usuários ROOT ao mínimo (idealmente 1-2)
- ROOT tem acesso total ao sistema
- Considere usar ADMIN para administradores regulares
- Nunca compartilhe credenciais ROOT

## Troubleshooting

### Badge não aparece após configurar
- Faça logout completo
- Limpe o cache do browser (Ctrl+Shift+Del)
- Faça login novamente

### Permissões não funcionam
- Verifique se o metadata está em `publicMetadata` (não `privateMetadata`)
- Verifique se o valor é exatamente `"ROOT"` (case-sensitive)
- Verifique os logs do Clerk Dashboard

### Menu Settings não aparece
- Confirme que o role está configurado como ROOT
- Verifique o componente MainLayout se está usando `hasPermission('settings.view')`

## Próximos passos

Após configurar o ROOT:
1. Configure o branding da sua empresa em `/settings/branding`
2. Configure domínios customizados em `/settings/domains`
3. Crie outros usuários e defina seus roles apropriados
4. Explore todas as funcionalidades do CRM

---

**Documentação criada em:** 16/11/2025  
**Versão:** 1.0  
**Autor:** Ciberforge Team
