"use client";
import { PollwithOptionT } from "@/types/PollwithOptions";
import PollPage from "./PollPage";
import { useMutation } from "@tanstack/react-query";
import { AuthVote } from "@/actions/vote/AuthVote";

type AuthPollT = {
  poll: PollwithOptionT;
  optionVoted: string | null;
};

const AuthPoll = ({ poll, optionVoted }: AuthPollT) => {
  const { mutateAsync: server_AuthVote } = useMutation({
    mutationFn: AuthVote,
  });

  const voteApiHandler = async (optionId: string) => {
    await server_AuthVote({
      optionId: optionId,
      pollId: poll.id,
    });
  };

  return (
    <PollPage
      poll={poll}
      optionVoted={optionVoted}
      voteApiHandler={voteApiHandler}
    />
  );
};

export default AuthPoll;
