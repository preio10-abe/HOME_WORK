class MazeModel {
  late final int rows;
  late final int cols;
  late List<List<int>> maze;

  int playerRow = 0;
  int playerCol = 0;

  MazeModel(this.rows, this.cols):maze = List.generate(rows, (_) => List.filled(cols, 0)) {
    maze[rows -1][cols -1] = 2;
  }

  void movePlayer(int dr, int dc) {
    final newRow = playerRow + dr;
    final newCol = playerCol + dc;

    if  (newRow >= 0 && newRow < rows && newCol >= 0 && newCol < cols) {
      playerRow = newRow;
      playerCol = newCol;
    }
  }

  bool isGoal() {
    return maze[playerRow][playerCol] == 2;
  }
}