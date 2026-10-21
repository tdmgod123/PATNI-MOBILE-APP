-- Run as project administrator after both migrations. Never accept a browser-provided owner.
-- This is the owner explicitly supplied by the shop proprietor in this session.
update public.owner_config set email='memonboy700@gmail.com' where id=true;
-- Pin owner_id to the confirmed Google user's UUID after first authorized login.
