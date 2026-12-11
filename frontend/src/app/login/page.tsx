import { Box, Flex } from '@radix-ui/themes';
import { LoginForm } from '@/components/auth/LoginForm';
import { RedirectIfAuthed } from '@/components/auth/RedirectIfAuthed';

export default function LoginPage() {
  return (
    <RedirectIfAuthed>
      <Flex direction="column" align="center" gap="5" width="100%">
        <Box width="100%">
          <LoginForm />
        </Box>
      </Flex>
    </RedirectIfAuthed>
  );
}
